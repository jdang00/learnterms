import type { Infer } from 'convex/values';
import {
	questionTypes,
	questionTypeDefinitions,
	type QuestionCounts,
	type QuestionType
} from './questionTypes';
import type {
	CandidateQuestion,
	ExistingQuestionSummary,
	StoredMarkdownPage,
	GenerationPlan
} from './shared';
import type { objectiveValidator } from './validators';
import { cleanPlainText, normalizeText } from './text';
import { stemSimilarity, answerText, matchesObjective } from './duplicates';

export type Objective = Infer<typeof objectiveValidator>;
export const MAX_ROUNDS = 6;
export const attemptLimit = (n: number) => Math.ceil(n * 3.6) + 5;
export const runDuration = (count: number) => Math.min(720_000, 150_000 + count * 9500);
export const emptyCounts = (): QuestionCounts => ({ learn: 0, clinical: 0, criticalThinking: 0 });

/** Start slightly wide. After a miss, use spare space in the same three-item
 * request for alternatives instead of serial single-question calls. */
export function draftTargets(
	deficit: QuestionCounts,
	round: number,
	history?: { requested: QuestionCounts; plan: GenerationPlan }
) {
	const result = emptyCounts();
	for (const type of questionTypes) {
		const n = deficit[type];
		if (!n) continue;
		const initial = type === 'criticalThinking' ? 2.4 : 1.7;
		// Include a small prior so two misses do not consume the whole reserve.
		const attempts =
			history?.plan.topicAllocations.filter((a) => a.questionType === type).length ?? 0;
		const kept = history ? history.requested[type] - n : 0;
		const multiplier =
			attempts >= 5 ? Math.max(1.5, Math.min(2.7, (attempts + 5) / (kept + 2))) : 1.8;
		result[type] =
			round === 0 ? (n < 3 ? n : Math.ceil(n * initial)) : Math.ceil((n * multiplier) / 3) * 3;
		// Small late gaps tend to be the hardest decisions. Try a second independent batch in parallel.
		if (round >= 2 && n <= 3) result[type] += 3;
	}
	return result;
}

export function remainingCounts(
	requested: QuestionCounts,
	candidates: Pick<CandidateQuestion, 'questionType'>[]
) {
	const remaining = { ...requested };
	for (const { questionType } of candidates)
		if (questionType) remaining[questionType] = Math.max(0, remaining[questionType] - 1);
	return remaining;
}

export function coverageText(question: ExistingQuestionSummary | CandidateQuestion) {
	const answer = '_id' in question ? answerText(question) : question.correctAnswers.join(' / ');
	return cleanPlainText(
		[question.objective?.slice(0, 175), question.stem.slice(-220), answer.slice(0, 85)]
			.filter(Boolean)
			.join(' — '),
		600
	);
}

export function overlap(a: string, b: string) {
	return normalizeText(a) === normalizeText(b) || stemSimilarity(a, b) >= 0.71;
}

export function readablePages(pages: StoredMarkdownPage[]) {
	return pages
		.map((p) => ({
			...p,
			text: p.text
				.replace(/data:image\/[^;\s]+;base64,[\w+/=]+/gi, '')
				.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
				.trim()
		}))
		.filter(({ text }) => {
			const body = text.replace(/^#+\s*(page|slide)\s*\d+.*$/gim, '');
			// The extractor retains slide headings and credits even when the only
			// contents below them are images. Keep the original quote on mixed pages.
			const claims = /\[image\]/i.test(body)
				? body
						.replace(/\[image\]/gi, '')
						.replace(/^\s*(?:#{1,6}\s+|(?:image\s+)?courtesy of\b).*$/gim, '')
				: body;
			return claims.replace(/[^\p{L}\p{N}]/gu, '').length >= 16;
		});
}

export function selectWave(
	pool: Objective[],
	needed: QuestionCounts,
	limit: number,
	exclude: string[],
	coveredPages: number[] = [],
	preferSections = false
) {
	const selected: Objective[] = [];
	const spare: Objective[] = [];
	const taken = emptyCounts();
	const used = new Map<number, number>();
	const record = (n: number) => used.set(n, (used.get(n) ?? 0) + 1);
	coveredPages.forEach(record);
	const covered = matchesObjective(exclude);
	const options = pool.filter((item) => item.section || !covered(item.objective));
	// Round-robin across types, favoring the most important objective on a less tested page.
	while (selected.length < limit) {
		let found = false;
		for (const type of [...questionTypes].reverse()) {
			if (taken[type] >= needed[type] || selected.length >= limit) continue;
			let best = -1,
				score = Infinity;
			options.forEach((o, index) => {
				if (o.type !== type) return;
				const penalty = o.section
					? (preferSections ? -1 : 5) +
						o.pages.reduce((s, n) => s + (used.get(n) ?? 0), 0) / o.pages.length
					: (used.get(o.pages[0]) ?? 0) + o.pages.filter((p) => used.has(p)).length * 0.15;
				const value = (o.rewriteAdvice ? 1.3 : 0) + penalty + index / Math.max(1, options.length);
				if (value < score) {
					score = value;
					best = index;
				}
			});
			if (best === -1) continue;
			const [choice] = options.splice(best, 1);
			selected.push(choice);
			record(choice.pages[0]);
			taken[type]++;
			found = true;
		}
		if (!found) break;
	}
	spare.push(...options);
	return { selected, spare };
}

export function appendWave(
	previous: GenerationPlan | undefined,
	selected: Objective[],
	round: number,
	sectionSize?: number
): GenerationPlan {
	const plan = previous ?? {
		workerBatches: [],
		topicAllocations: [],
		coverageNotes: [],
		riskNotes: []
	};
	const groups = new Map<string, Objective[]>();
	for (const type of [...questionTypes].reverse()) {
		for (const item of selected.filter((o) => o.type === type)) {
			const category = sectionSize && item.section ? 'section' : type;
			const scope = category + ':' + (item.section ? item.pages.join(',') : 'targeted');
			if (!groups.has(scope)) groups.set(scope, []);
			groups.get(scope)!.push(item);
		}
	}
	for (const group of groups.values()) {
		const size =
			sectionSize && group[0].section
				? sectionSize
				: group[0].type === 'criticalThinking' &&
					  group.length >= 4 &&
					  new Set(group.flatMap((o) => o.pages)).size > 4
					? 2
					: 3;
		for (let i = 0; i < group.length; i += size) {
			const items = group.slice(i, i + size);
			const taskId = 'r' + round + 'w' + plan.workerBatches.length;
			const type = items.every((o) => o.type === items[0].type) ? items[0].type : undefined;
			plan.workerBatches.push({
				taskId,
				label: (type ? questionTypeDefinitions[type].label : 'Mixed') + ' · ' + items[0].title,
				plannedCount: items.length,
				questionType: type,
				topicCount: items.length,
				topicTitles: items.map((o) => o.title),
				sourcePages: [...new Set(items.flatMap((o) => o.pages))]
			});
			items.forEach((o, n) =>
				plan.topicAllocations.push({
					taskId,
					topicId: taskId + 'q' + n,
					topicTitle: o.title,
					plannedCount: 1,
					questionType: o.type,
					sourcePages: o.pages,
					notes: o.objective,
					...(o.section ? { section: true } : {}),
					...(o.rewriteAdvice ? { rewriteAdvice: o.rewriteAdvice } : {})
				})
			);
		}
	}
	return plan;
}

/** Rank only drafts that have passed all evidence checks. Fill each type separately,
 * reward underrepresented pages, and break ties by the original assignment. */
export function choosePortfolio(
	fresh: CandidateQuestion[],
	previous: CandidateQuestion[],
	counts: QuestionCounts
) {
	const remaining = remainingCounts(counts, previous);
	const kept = new Set<string>();
	const pages = new Map<number, number>();
	function record(c: CandidateQuestion) {
		for (const n of c.sourcePageNumbers) pages.set(n, (pages.get(n) ?? 0) + 1);
	}
	previous.forEach(record);
	function score(c: CandidateQuestion) {
		const overlap =
			c.sourcePageNumbers.reduce((sum, n) => sum + (pages.get(n) ?? 0), 0) /
			Math.max(c.sourcePageNumbers.length, 1);
		return (c.priority === 'core' ? 3 : 0) + (c.duplicateRisk === 'low' ? 1 : 0) - overlap;
	}
	const options = [...fresh].sort((a, b) => a.topicId.localeCompare(b.topicId));
	while (true) {
		let winner: CandidateQuestion | undefined;
		let best = -Infinity;
		for (const item of options) {
			if (!item.questionType || remaining[item.questionType] === 0 || kept.has(item.topicId))
				continue;
			const value = score(item);
			if (value > best) {
				winner = item;
				best = value;
			}
		}
		if (!winner) break;
		kept.add(winner.topicId);
		remaining[winner.questionType!]--;
		record(winner);
	}
	return kept;
}

export function shortfall(counts: Record<QuestionType, number>) {
	return questionTypes
		.filter((type) => counts[type] > 0)
		.map((type) => counts[type] + ' ' + questionTypeDefinitions[type].label)
		.join(', ');
}
