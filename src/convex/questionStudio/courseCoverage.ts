import type { Doc, Id } from '../_generated/dataModel';
import type { QueryCtx } from '../_generated/server';
import type { CandidateQuestion, ExistingQuestionSummary } from './shared';
import { cleanPlainText } from './text';
import { namedDecision, sharesClue } from './neighbors';

type Reader = Pick<QueryCtx, 'db'>;
type Entry = Doc<'questionDecisions'>;
export type CourseQuestion = ExistingQuestionSummary & { courseModule: string };
const MAX_SIBLINGS = 40;
const MAX_ITEMS = 900;

/** Resolve access from the current module so moves immediately change the comparison set. */
export async function readCourseCoverage(
	ctx: Reader,
	moduleId: Id<'module'>,
	known: ExistingQuestionSummary[] = []
) {
	const target = await ctx.db.get(moduleId);
	if (!target || target.deletedAt) throw Error('Module not found');
	const modules = await ctx.db
		.query('module')
		.withIndex('by_classId', (q) => q.eq('classId', target.classId))
		.order('desc')
		.take(MAX_SIBLINGS + 2);
	const other = modules.filter(
		(m) =>
			m._id !== moduleId &&
			!m.deletedAt &&
			m.status !== 'archived' &&
			(!m.cohortId || !target.cohortId || m.cohortId === target.cohortId)
	);
	const covered = new Set(known.map((q) => q._id));
	const items: CourseQuestion[] = [];
	let limited = modules.length > MAX_SIBLINGS + 1 || other.length > MAX_SIBLINGS;
	let read = 0;
	for (const module of other.slice(0, MAX_SIBLINGS)) {
		if (read >= MAX_ITEMS) {
			limited = true;
			break;
		}
		const n = Math.min(150, MAX_ITEMS - read);
		const rows = await ctx.db
			.query('questionDecisions')
			.withIndex('by_module', (q) => q.eq('moduleId', module._id))
			.order('desc')
			.take(n + 1);
		if (rows.length > n || (!rows.length && (module.questionCount ?? 0) > 0)) limited = true;
		read += rows.length;
		for (const row of rows.slice(0, n)) {
			if (covered.has(row.questionId)) continue;
			items.push(courseQuestion(row, module.title));
		}
	}
	return { items, limited };
}

export function courseQuestion(
	row: Pick<Entry, 'questionId' | 'stem' | 'answer' | 'rationale' | 'objective' | 'status'>,
	courseModule: string
): CourseQuestion {
	return {
		_id: row.questionId,
		courseModule,
		stem: row.stem,
		options: [],
		correctAnswers: [row.answer],
		rationale: row.rationale,
		objective: row.objective,
		status: row.status
	};
}

const generic = new Set(
	'the for which what when best most typical following example how patient condition symptoms diagnosis management commonly associated treatment present presents finding answer question choose select include would likely with this that these those based should could shown image photo sign examination exam only from been than have will used describe your option'.split(
		' '
	)
);
const plain = (s: string) =>
	cleanPlainText(s, s.length)
		.normalize('NFKC')
		.toLowerCase()
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&amp;/g, '&');
const visual = /\b(?:picture[ds]?|photographs?|images?|shown|depicted|illustrated|exhibit)\b/i;
function words(text: string) {
	return new Set(
		(text.match(/[\p{L}\p{N}]+/gu) ?? []).filter((t) => t.length > 2 && !generic.has(t))
	);
}
function common(a: Set<string>, b: Set<string>) {
	let count = 0;
	for (const w of a) if (b.has(w)) count++;
	return count;
}
function terms(q: Pick<CandidateQuestion, 'stem' | 'correctAnswers'> & { rationale?: string }) {
	const stem = plain(q.stem);
	const key = plain(q.correctAnswers.join(' / '));
	const rationale = plain(q.rationale ?? '');
	const cues = words(stem);
	const explanation = words(rationale);
	return {
		stem,
		key,
		rationale,
		words: cues,
		explanation,
		decision: namedDecision(key, cues, explanation),
		visual: visual.test(stem)
	};
}

type Match = { question: CourseQuestion; risk: 'high' | 'medium'; score: number };

/** Across lectures, a common answer or a short image prompt is weak evidence.
 * Compare the tested wording and teaching relationship before treating it as a repeat. */
export function courseMatcher(items: CourseQuestion[]) {
	const bank = items.map((question) => ({ question, features: terms(question) }));
	return (candidate: CandidateQuestion) => {
		if (!bank.length) return [];
		const a = terms(candidate);
		const matches: Match[] = [];
		for (const { question, features: b } of bank) {
			if (a.visual || b.visual || !a.key || !b.key) continue;
			const sameKey = a.key === b.key;
			const shared = common(a.words, b.words);
			const repeated = sharesClue(a.decision, b.decision);
			if (!sameKey && !repeated && shared < 3) continue;
			const stem = shared / Math.max(1, a.words.size + b.words.size - shared);
			const reasons = common(a.explanation, b.explanation);
			const evidence = reasons / Math.max(1, a.explanation.size + b.explanation.size - reasons);
			const named =
				(a.key.length >= 5 && b.rationale.includes(a.key)) ||
				(b.key.length >= 5 && a.rationale.includes(b.key));
			const strong =
				sameKey &&
				((shared >= 2 && a.stem === b.stem) ||
					(shared >= 4 && stem >= 0.8) ||
					(reasons >= 6 && evidence >= 0.63) ||
					(shared >= 3 && stem >= 0.45 && reasons >= 4 && evidence >= 0.36));
			if (
				strong ||
				repeated ||
				(sameKey && ((shared >= 2 && stem >= 0.35) || (reasons >= 4 && evidence >= 0.38))) ||
				(shared >= 3 && (stem >= 0.67 || (stem >= 0.43 && (named || evidence >= 0.38))))
			) {
				matches.push({ question, risk: strong ? 'high' : 'medium', score: stem + evidence });
			}
		}
		return matches
			.sort((a, b) => Number(b.risk === 'high') - Number(a.risk === 'high') || b.score - a.score)
			.slice(0, 4);
	};
}

export function includeCourseMatches(
	duplicate: { risk: CandidateQuestion['duplicateRisk']; similarQuestionIds: Id<'question'>[] },
	matches: Match[]
) {
	const risk =
		duplicate.risk === 'high' || matches[0]?.risk === 'high'
			? 'high'
			: duplicate.risk === 'medium' || matches.length
				? 'medium'
				: 'low';
	return {
		risk,
		similarQuestionIds: [
			...new Set([...duplicate.similarQuestionIds, ...matches.map((m) => m.question._id)])
		].slice(0, 5)
	} as const;
}
