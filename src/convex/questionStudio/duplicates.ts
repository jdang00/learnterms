import type { DuplicateContext, QualitySlot } from './quality';
import type { Id } from '../_generated/dataModel';
import type { CandidateQuestion, DuplicateRisk, ExistingQuestionSummary } from './shared';
import { normalizeText } from './text';

function tokenize(value: string) {
	const stop = new Set([
		'the',
		'a',
		'an',
		'and',
		'or',
		'of',
		'to',
		'in',
		'for',
		'with',
		'is',
		'are',
		'which',
		'what',
		'best',
		'most',
		'following'
	]);
	return normalizeText(value)
		.split(' ')
		.filter((token) => token.length > 2 && !stop.has(token));
}

function jaccard(a: string[], b: string[]) {
	const left = new Set(a);
	const right = new Set(b);
	if (left.size === 0 || right.size === 0) return 0;
	let intersection = 0;
	for (const token of left) if (right.has(token)) intersection++;
	return intersection / (left.size + right.size - intersection);
}

export function stemSimilarity(a: string, b: string) {
	const normalizedA = normalizeText(a);
	const normalizedB = normalizeText(b);
	if (!normalizedA || !normalizedB) return 0;
	if (normalizedA === normalizedB) return 1;
	if (normalizedA.includes(normalizedB) || normalizedB.includes(normalizedA)) return 0.92;
	return jaccard(tokenize(normalizedA), tokenize(normalizedB));
}

export function answerText(question: ExistingQuestionSummary) {
	return question.correctAnswers
		.map(
			(id) =>
				question.options.find((option) => option.startsWith(id + ':'))?.slice(id.length + 1) ?? id
		)
		.join(' / ');
}
function answerSimilarity(a: string, b: string) {
	const plain = (s: string) =>
		s
			.toLowerCase()
			.replace(/<[^>]+>/g, '')
			.trim()
			.replace(/\s+/g, ' ');
	if (plain(a) && plain(a) === plain(b)) return 1;
	return jaccard(tokenize(a), tokenize(b));
}

function candidateConceptSimilarity(left: CandidateQuestion, right: CandidateQuestion) {
	const leftConcept = tokenize(`${left.stem} ${left.rationale}`);
	const rightConcept = tokenize(`${right.stem} ${right.rationale}`);
	return jaccard(leftConcept, rightConcept);
}

export function scoreDuplicateRisk(
	candidate: CandidateQuestion,
	existingQuestions: ExistingQuestionSummary[],
	otherCandidates: CandidateQuestion[] = []
): { risk: DuplicateRisk; similarQuestionIds: Id<'question'>[] } {
	let risk: DuplicateRisk = 'low';
	const similarQuestionIds: Id<'question'>[] = [];

	for (const existing of existingQuestions) {
		const stemScore = stemSimilarity(candidate.stem, existing.stem);
		const answerScore = answerSimilarity(
			candidate.correctAnswers.join(' / '),
			answerText(existing)
		);
		const rationaleScore = stemSimilarity(
			candidate.rationale,
			existing.rationale ?? existing.searchText ?? ''
		);

		if (
			stemScore >= 0.78 ||
			(stemScore >= 0.48 && answerScore >= 0.55) ||
			(answerScore >= 0.8 && rationaleScore >= 0.45) ||
			(candidate.objective &&
				existing.objective &&
				stemSimilarity(candidate.objective, existing.objective) >= 0.71)
		) {
			risk = 'high';
			similarQuestionIds.push(existing._id);
			continue;
		}
		if (stemScore >= 0.5 || answerScore >= 0.65 || rationaleScore >= 0.62) {
			if (risk !== 'high') risk = 'medium';
			similarQuestionIds.push(existing._id);
		}
	}

	for (const other of otherCandidates) {
		const stemScore = stemSimilarity(candidate.stem, other.stem);
		const answerScore = answerSimilarity(
			candidate.correctAnswers.join(' / '),
			other.correctAnswers.join(' / ')
		);
		const rationaleScore = stemSimilarity(candidate.rationale, other.rationale);
		const conceptScore = candidateConceptSimilarity(candidate, other);
		if (
			(candidate.objective &&
				other.objective &&
				stemSimilarity(candidate.objective, other.objective) >= 0.71) ||
			stemScore >= 0.78 ||
			(stemScore >= 0.48 && answerScore >= 0.55) ||
			(stemScore >= 0.42 && rationaleScore >= 0.6) ||
			(answerScore >= 0.8 && conceptScore >= 0.3)
		) {
			risk = 'high';
		} else if (
			(stemScore >= 0.5 || rationaleScore >= 0.58 || conceptScore >= 0.42) &&
			risk === 'low'
		) {
			risk = 'medium';
		}
	}

	return { risk, similarQuestionIds: [...new Set(similarQuestionIds)].slice(0, 5) };
}

/** Rank existing questions for this batch; never let them crowd out reserved objectives. */
export function selectDuplicateContext(
	slots: QualitySlot[],
	existing: Array<{ stem: string; topicTitle?: string }>,
	reserved: string[] = []
): DuplicateContext {
	const terms = new Set(
		slots.flatMap(
			(slot) =>
				`${slot.topicTitle} ${slot.objective} ${slot.evidence.map((chunk) => chunk.text).join(' ')}`
					.toLowerCase()
					.match(/[a-z0-9]{4,}/g) ?? []
		)
	);
	return {
		existing: existing
			.map((question, index) => ({
				stem: question.stem,
				index,
				score: [...terms].reduce(
					(score, term) =>
						score +
						Number(`${question.topicTitle ?? ''} ${question.stem}`.toLowerCase().includes(term)),
					0
				)
			}))
			.filter((question) => question.score > 0)
			.sort((a, b) => b.score - a.score || a.index - b.index)
			.slice(0, 12)
			.map((question) => question.stem),
		reserved: [...new Set(reserved)]
	};
}
