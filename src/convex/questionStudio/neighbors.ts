import { cleanPlainText } from './text';

const common = new Set(
	'about after also among and answer are associated been being best but called can case cause causes change changes choose clinical common compared correct could describes does during effect false finding findings following for from given had has have his how incorrect into its less likely more most not now often only option options other patient patients present presents reported result seen she should sign signs study such than that the their then there these they this those true typically use used using usually was what when where which who whom will with without would'.split(
		' '
	)
);

function terms(raw: string) {
	const words =
		cleanPlainText(raw, raw.length)
			.normalize('NFKC')
			.toLowerCase()
			.match(/[\p{L}\p{N}]{3,}/gu) ?? [];
	return words
		.filter((w) => !common.has(w) && /\p{L}/u.test(w))
		.map((w) => (w.length > 5 && /[^siu]s$/.test(w) ? w.slice(0, -1) : w));
}

function features(raw: string) {
	return new Set(terms(raw));
}

function phrases(text: string) {
	const words = terms(text);
	return new Set(words.slice(1).map((word, i) => words[i] + ' ' + word));
}

export function explanationPhrases(stem: string, rationale: string) {
	const explanation = phrases(rationale);
	for (const pair of phrases(stem)) explanation.delete(pair);
	return explanation;
}

export function sharedTerms(a: Set<string>, b: Set<string>, minimum: number) {
	if (a.size < minimum || b.size < minimum) return false;
	if (a.size > b.size) return sharedTerms(b, a, minimum);
	let count = 0;
	for (const term of a) if (!common.has(term) && b.has(term) && ++count === minimum) return true;
	return false;
}

/** Retrieve exclusions, never evidence. Common vocabulary gets less weight and each
 * assignment gets its best neighbor before any assignment gets a second. */
export function neighborIndexes(targets: string[], bank: string[], limit: number) {
	if (!bank.length || !targets.length || limit <= 0) return [];
	const index = new Map<string, number[]>();
	const lengths: number[] = [];
	const seen = new Set<string>();
	for (const [i, text] of bank.entries()) {
		if (seen.has(text)) continue;
		seen.add(text);
		const words = features(text);
		lengths[i] = words.size;
		for (const token of words) {
			const rows = index.get(token);
			if (rows) rows.push(i);
			else index.set(token, [i]);
		}
	}
	const queues = targets.map((target) => {
		const scores = new Map<number, number>();
		const terms = features(target);
		for (const word of terms) {
			const hits = index.get(word);
			if (!hits) continue;
			const weight = Math.log1p((seen.size + 0.5) / (hits.length + 0.5));
			for (const i of hits) scores.set(i, (scores.get(i) ?? 0) + weight);
		}
		return [...scores]
			.map(([i, value]) => ({ i, score: value / Math.sqrt(lengths[i] * terms.size) }))
			.sort((a, b) => b.score - a.score || a.i - b.i)
			.slice(0, limit);
	});
	const picked = new Set<number>();
	while (picked.size < limit) {
		const round = queues.flatMap((queue) => {
			const next = queue.find((row) => !picked.has(row.i));
			return next ? [next] : [];
		});
		if (!round.length) break;
		for (const { i } of round.sort((a, b) => b.score - a.score || a.i - b.i)) {
			picked.add(i);
			if (picked.size === limit) break;
		}
	}
	return [...picked];
}

/** A shared answer alone is weak evidence. A distinctive clue repeated in both
 * stems and both explanations warrants a closer look, including across decks. */
export function namedDecision(key: string, stem: Set<string>, explanation: Set<string>) {
	const name = key.replace(/^(?:in (?:the )?|the |an? )/, '').trim();
	if (!/\p{L}{5}/u.test(name)) return;
	const clues = new Set<string>();
	for (const word of stem) {
		if (word.length >= 5 && !common.has(word) && !name.includes(word) && explanation.has(word))
			clues.add(word);
	}
	if (clues.size >= 2) return { name, clues };
}

type NamedDecision = ReturnType<typeof namedDecision>;
export function sharesClue(a: NamedDecision, b: NamedDecision) {
	if (!a || !b || a.name !== b.name) return false;
	let matches = 0;
	for (const term of a.clues) if (b.clues.has(term) && ++matches === 2) return true;
	return false;
}
