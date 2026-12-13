import { MAX_PDF_PAGES } from '../documentParsing';
import { readablePages, type Objective } from './coverage';
import { questionTypes, type QuestionCounts, type QuestionType } from './questionTypes';
import type { GenerationPlan, StoredMarkdownPage } from './shared';
import { normalizeText } from './text';

const reference =
	/^(?:references?|bibliography|suggested readings?|additional readings?|course logistics|questions?|thank you)\s*[:!?]*$/i;
const noise =
	/(?:https?:\/\/\S+|www\.\S+|\[image\]|\b(?:doi|pmid)\s*:\s*\S+|\[[^\]]*\]\([^)]+\))/gi;
const words = (s: string) =>
	normalizeText(s)
		.split(' ')
		.filter((w) => w.length >= 4 || /\d/.test(w));

/** Ranking only. The author still sees the original, intact passages.
 * Repeated phrases in the inventory lower priority without blacklisting a page. */
export function readingWeights(pages: StoredMarkdownPage[], avoid: string[]) {
	const seen = new Set<string>();
	for (const decision of avoid) {
		const terms = words(decision);
		for (let i = 1; i < terms.length; i++) seen.add(terms[i - 1] + ' ' + terms[i]);
	}
	const weights: number[] = Array(MAX_PDF_PAGES + 1).fill(0);
	for (const { pageNumber, text } of readablePages(pages)) {
		if (pageNumber < 1 || pageNumber > MAX_PDF_PAGES) continue;
		const lines = text
			.replace(noise, ' ')
			.split('\n')
			.map((s) => s.replace(/^[\s#*>-]+/, '').trim())
			.filter(Boolean);
		if (!lines.length || reference.test(lines[0])) continue;
		const body = lines
			.filter((s) => !s.endsWith('?') && !/^(?:image )?courtesy of\b/i.test(s))
			.join(' ');
		const terms = words(body);
		if (terms.length < 7 || body.length < 60) continue;
		const novel = new Set<string>();
		for (let i = 1; i < terms.length; i++) {
			const pair = terms[i - 1] + ' ' + terms[i];
			if (!seen.has(pair)) novel.add(pair);
		}
		weights[pageNumber] = Math.min(100, novel.size + Math.min(20, Math.floor(terms.length / 4)));
	}
	return weights;
}

const target = {
	learn: 'Find an untested rule, exception or meaningful comparison.',
	clinical:
		'Give findings instead of naming the tested condition. A change in a finding should make a specific rival correct.',
	criticalThinking:
		'Connect two stated relationships. Require a hidden intermediate to predict a different finding, choice or consequence.'
};

/** Recombine nearby evidence across the initial section boundaries. Prefer
 * underused facts on rich pages over uncited captions and reading lists. */
export function refillSections(
	remaining: QuestionCounts,
	allowed: Record<QuestionType, number[]>,
	covered: number[],
	plan: GenerationPlan,
	round: number,
	weights: number[]
) {
	const load = new Map<number, number>();
	for (const n of covered) load.set(n, (load.get(n) ?? 0) + 1);
	const attempted = new Map<number, number>();
	const previous = new Set<string>();
	for (const a of plan.topicAllocations) {
		if (a.section) previous.add(a.sourcePages.join());
		for (const n of a.sourcePages) attempted.set(n, (attempted.get(n) ?? 0) + 1);
	}
	const rank = (n: number) =>
		(weights[n] ?? 0) / (1 + (load.get(n) ?? 0) * 0.55 + (attempted.get(n) ?? 0) * 0.12);
	const scopes = new Map<string, QuestionType[]>();
	for (const type of [...questionTypes].reverse()) {
		if (!remaining[type]) continue;
		const key = allowed[type].join();
		scopes.set(key, [...(scopes.get(key) ?? []), type]);
	}
	const result: Objective[] = [];
	for (const types of scopes.values()) {
		const pages = allowed[types[0]].filter((n) => weights[n] > 0);
		if (pages.length < 3) continue;
		const needs: QuestionType[] = [];
		for (let i = 0; i < 40; i++) {
			const next = types.filter((t) => i < Math.max(2, Math.ceil(remaining[t] * 1.5)));
			if (!next.length) break;
			needs.push(...next);
		}
		const used = new Set<number>();
		const width = Math.min(pages.length, round % 2 ? 8 : 12);
		const groups = Math.min(10, Math.max(2, Math.ceil(needs.length / 4)));
		const windows: number[][] = [];
		for (let i = 0; i < groups; i++) {
			const options = pages
				.map((_, j) => pages.slice(j, j + width))
				.filter(
					(group) =>
						group.length >= Math.min(4, width) &&
						!previous.has(group.join()) &&
						group.filter((n) => !used.has(n)).length >= 3
				)
				.map((group) => ({
					group,
					score: group.reduce((s, n) => s + (used.has(n) ? 0 : rank(n)), 0)
				}));
			const best = options.sort((a, b) => b.score - a.score)[0];
			if (!best) break;
			windows.push(best.group);
			best.group.forEach((n) => used.add(n));
		}
		for (const [i, type] of needs.entries()) {
			if (i >= windows.length * 4) break;
			const section = windows[i % windows.length];
			const focus = [...section].sort((a, b) => rank(b) - rank(a)).slice(0, 3);
			result.push({
				type,
				pages: section,
				section: true,
				title: 'Pages ' + section[0] + '–' + section.at(-1),
				objective:
					target[type] +
					' Look for unused relationships around pages ' +
					focus.join(', ') +
					'. Compare the full reading. Avoid earlier decisions even if the case or values change.'
			});
		}
	}
	return result;
}
