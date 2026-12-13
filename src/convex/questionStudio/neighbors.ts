import { cleanPlainText } from './text';

const common = new Set(
	'about after also among and answer are associated been being best but called can case cause causes change changes choose clinical common compared correct could describes does during effect false finding findings following for from given had has have his how incorrect into its less likely more most not now often only option options other patient patients present presents reported result seen she should sign signs study such than that the their then there these they this those true typically use used using usually was what when where which who whom will with without would'.split(
		' '
	)
);

function features(raw: string) {
	const words =
		cleanPlainText(raw, raw.length)
			.normalize('NFKC')
			.toLowerCase()
			.match(/[\p{L}\p{N}]{3,}/gu) ?? [];
	return new Set(
		words
			.filter((w) => !common.has(w) && /\p{L}/u.test(w))
			.map((w) => (w.length > 5 && /[^siu]s$/.test(w) ? w.slice(0, -1) : w))
	);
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
