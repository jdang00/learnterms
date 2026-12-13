import { questionTypes, type QuestionCounts } from './questionTypes';
import type { Objective } from './coverage';
import type { GenerationPlan } from './shared';

/** Rebuild the reading list from what survived. Previous attempts may have used
 * a section without ever testing some of its best-supported material. */
export function revisit(
	remaining: QuestionCounts,
	allowed: Record<keyof QuestionCounts, number[]>,
	covered: number[],
	plan: GenerationPlan,
	round: number
) {
	const result: Objective[] = [];
	const load = new Map<number, number>();
	for (const n of covered) load.set(n, (load.get(n) ?? 0) + 1);
	for (const type of questionTypes) {
		const n = remaining[type];
		const pages = allowed[type];
		if (!n || pages.length < 16) continue;
		const previous = plan.topicAllocations.filter((a) => a.section && a.questionType === type);
		const attempted = new Map<number, number>();
		for (const a of previous)
			for (const num of a.sourcePages) attempted.set(num, (attempted.get(num) ?? 0) + 1);
		const need = Math.min(4, Math.ceil(n / 2) + 1);
		const used = new Set<number>();
		const compact = round % 2 === 1;
		const width = compact ? 11 : 16;
		// Alternate a focused section and a wider reading. Only schedule a window
		// when at least one uncited page remains to anchor a new decision.
		for (let group = 0; group < need; group++) {
			const options = pages
				.map((x, i) => {
					const from = Math.max(0, Math.min(pages.length - width, i - Math.floor(width / 2)));
					const section = pages.slice(from, from + width);
					const density =
						section.reduce((s, p) => s + (load.get(p) ?? 0) + (attempted.get(p) ?? 0) * 0.4, 0) /
						section.length;
					const unused = section.filter((p) => !load.has(p));
					return { x, section, density, unused };
				})
				.filter(
					({ x, unused, section }) =>
						!load.has(x) &&
						!used.has(x) &&
						unused.length >= 2 &&
						section.filter((p) => used.has(p)).length <= 3 &&
						!previous.some((a) => a.sourcePages.join(',') === section.join(','))
				);
			const best = options.sort(
				(a, b) => a.density - b.density || b.unused.length - a.unused.length
			)[0];
			if (!best) break;
			const { section, unused } = best;
			section.forEach((p) => used.add(p));
			const title = 'Pages ' + section[0] + '–' + section.at(-1);
			const task =
				type === 'criticalThinking'
					? 'Find a hidden intermediate. Present a specific observation and ask for the predicted result of a different test, the likely origin, or the downstream consequence. Both the recognition and the link to the endpoint must be explicit in the passages.'
					: type === 'clinical'
						? 'Give an observed finding that rules in one of two plausible interpretations.'
						: 'Choose a useful distinction between neighboring facts. Look at minor headings as well as major ones.';
			const objective =
				task +
				' Start from a relationship on an underused page (' +
				unused.join(', ') +
				'). Other pages supply context and alternatives. Avoid prior decisions.';
			for (let i = 0; i < Math.min(3, unused.length); i++)
				result.push({ title, objective, type, pages: section, section: true });
		}
	}
	return result;
}
