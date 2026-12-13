import {
	explanationPhrases,
	namedDecision,
	neighborIndexes,
	sharedTerms,
	sharesClue
} from './neighbors';
import type { DuplicateContext, QualitySlot } from './quality';
import type { Id } from '../_generated/dataModel';
import type { CandidateQuestion, DuplicateRisk, ExistingQuestionSummary } from './shared';
import { HTML_TAG, normalizeText } from './text';

const stop = new Set('the and for with are which what best most following'.split(' '));

function features(value: string) {
	const text = normalizeText(value);
	const words = new Set(text.split(' ').filter((token) => token.length > 2 && !stop.has(token)));
	return { text, words };
}

function jaccard(left: Set<string>, right: Set<string>) {
	if (!left.size || !right.size) return 0;
	if (left.size > right.size) return jaccard(right, left);
	let intersection = 0;
	for (const word of left) if (right.has(word)) intersection++;
	return intersection / (left.size + right.size - intersection);
}

type TextProfile = ReturnType<typeof features>;
function similarity(a: TextProfile, b: TextProfile) {
	if (!a.text || !b.text) return 0;
	if (a.text === b.text) return 1;
	if (a.text.includes(b.text) || b.text.includes(a.text)) return 0.92;
	return jaccard(a.words, b.words);
}

export function stemSimilarity(a: string, b: string) {
	return similarity(features(a), features(b));
}

export function matchesObjective(excluded: string[]) {
	const bank = excluded.map(features);
	return (value: string) => {
		const a = features(value);
		return bank.some((b) => a.text === b.text || similarity(a, b) >= 0.71);
	};
}

export function answerText(question: ExistingQuestionSummary) {
	return question.correctAnswers
		.map(
			(id) =>
				question.options.find((option) => option.startsWith(id + ':'))?.slice(id.length + 1) ?? id
		)
		.join(' / ');
}

function profile(q: CandidateQuestion | ExistingQuestionSummary) {
	const saved = '_id' in q;
	const answer = saved ? answerText(q) : q.correctAnswers.join(' / ');
	const reason = saved ? (q.rationale ?? q.searchText ?? '') : q.rationale;
	const documentId = saved ? q.sourceDocumentId : q.metadata?.sourceDocumentId;
	const stem = features(q.stem);
	const rationale = features(reason);
	const key = answer.toLowerCase().replace(HTML_TAG, '').trim().replace(/\s+/g, ' ');
	return {
		stem,
		rationale,
		documentId,
		pages: q.sourcePageNumbers ?? [],
		phrases:
			documentId && q.sourcePageNumbers?.length && q.rationale
				? explanationPhrases(q.stem, q.rationale)
				: undefined,
		concept: saved ? new Set<string>() : features(q.stem + ' ' + reason).words,
		objective: q.objective ? features(q.objective) : undefined,
		key,
		decision: namedDecision(key, stem.words, rationale.words),
		answer: features(answer).words
	};
}
type Profile = ReturnType<typeof profile>;
function answerSimilarity(a: Profile, b: Profile) {
	return a.key && a.key === b.key ? 1 : jaccard(a.answer, b.answer);
}

/** Reversing a comparison can change both the stem and the key. A common
 * passage plus repeated reasoning warrants a side-by-side review. */
function repeatsExplanation(a: Profile, b: Profile) {
	return (
		a.phrases &&
		b.phrases &&
		a.documentId === b.documentId &&
		a.pages.some((p) => b.pages.includes(p)) &&
		sharedTerms(a.stem.words, b.stem.words, 3) &&
		sharedTerms(a.phrases, b.phrases, 4)
	);
}

/** Reuse immutable text profiles only within this transaction. Added rows participate
 * in every later comparison, including earlier picks in the same save. */
export function duplicateScorer() {
	const cache = new WeakMap<CandidateQuestion | ExistingQuestionSummary, Profile>();
	function read(q: CandidateQuestion | ExistingQuestionSummary) {
		const saved = cache.get(q);
		if (saved) return saved;
		const prepared = profile(q);
		cache.set(q, prepared);
		return prepared;
	}
	return function score(
		candidate: CandidateQuestion,
		existingQuestions: ExistingQuestionSummary[],
		otherCandidates: CandidateQuestion[] = []
	): { risk: DuplicateRisk; similarQuestionIds: Id<'question'>[] } {
		let risk: DuplicateRisk = 'low';
		const similarQuestionIds: Id<'question'>[] = [];
		const a = read(candidate);

		for (const existing of existingQuestions) {
			const b = read(existing);
			const stemScore = similarity(a.stem, b.stem);
			const answerScore = answerSimilarity(a, b);
			const rationaleScore = similarity(a.rationale, b.rationale);
			if (
				stemScore >= 0.78 ||
				(stemScore >= 0.48 && answerScore >= 0.55) ||
				(answerScore >= 0.8 && rationaleScore >= 0.45) ||
				(a.objective && b.objective && similarity(a.objective, b.objective) >= 0.71)
			) {
				risk = 'high';
				similarQuestionIds.push(existing._id);
				continue;
			}
			if (
				stemScore >= 0.5 ||
				answerScore >= 0.65 ||
				rationaleScore >= 0.62 ||
				sharesClue(a.decision, b.decision) ||
				repeatsExplanation(a, b)
			) {
				if (risk !== 'high') risk = 'medium';
				similarQuestionIds.push(existing._id);
			}
		}

		for (const other of otherCandidates) {
			if (risk === 'high') break;
			const b = read(other);
			const stemScore = similarity(a.stem, b.stem);
			const answerScore = answerSimilarity(a, b);
			const rationaleScore = similarity(a.rationale, b.rationale);
			const conceptScore = jaccard(a.concept, b.concept);
			if (
				(a.objective && b.objective && similarity(a.objective, b.objective) >= 0.71) ||
				stemScore >= 0.78 ||
				(stemScore >= 0.48 && answerScore >= 0.55) ||
				(stemScore >= 0.42 && rationaleScore >= 0.6) ||
				(answerScore >= 0.8 && conceptScore >= 0.3)
			) {
				risk = 'high';
			} else if (
				(stemScore >= 0.5 ||
					rationaleScore >= 0.58 ||
					conceptScore >= 0.42 ||
					sharesClue(a.decision, b.decision) ||
					repeatsExplanation(a, b)) &&
				risk === 'low'
			) {
				risk = 'medium';
			}
		}

		return { risk, similarQuestionIds: [...new Set(similarQuestionIds)].slice(0, 5) };
	};
}
export function scoreDuplicateRisk(
	candidate: CandidateQuestion,
	existing: ExistingQuestionSummary[],
	others: CandidateQuestion[] = []
) {
	return duplicateScorer()(candidate, existing, others);
}

/** Rank existing questions for this batch; never let them crowd out reserved objectives. */
export function selectDuplicateContext(
	slots: QualitySlot[],
	existing: Array<{ stem: string; topicTitle?: string }>,
	reserved: string[] = []
): DuplicateContext {
	const target = slots.map((s) =>
		[s.topicTitle, s.objective, ...s.evidence.map((c) => c.text)].join(' ')
	);
	const keys = existing.map((q) => [q.topicTitle, q.stem].filter(Boolean).join(' '));
	return {
		existing: neighborIndexes(target, keys, 12).map((i) => existing[i].stem),
		reserved: [...new Set(reserved)]
	};
}
