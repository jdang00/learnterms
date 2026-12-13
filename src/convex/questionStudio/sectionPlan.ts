import { supportScope, type ContrastInput } from './contrastPlan';
import { emptyCounts, readablePages, type Objective } from './coverage';
import { questionTypes, type QuestionType, type QuestionCounts } from './questionTypes';
import type { GenerationPlan, StoredMarkdownPage } from './shared';
import { cleanPlainText } from './text';

export const SECTION_SIZE = 5;

export function sectionTargets(
	deficit: QuestionCounts,
	round: number,
	history?: { requested: QuestionCounts; plan: GenerationPlan }
) {
	const targets = emptyCounts();
	for (const type of questionTypes) {
		const missing = deficit[type];
		if (!missing) continue;
		const initial = { learn: 1.3, clinical: 1.5, criticalThinking: 2 }[type];
		const tried = history?.plan.topicAllocations.filter((a) => a.questionType === type).length ?? 0;
		const kept = history ? history.requested[type] - missing : 0;
		const factor =
			round === 0 ? initial : Math.max(initial, Math.min(2.2, (tried + 4) / (kept + 4 / initial)));
		targets[type] = Math.max(round ? 3 : 0, Math.ceil(missing * factor));
	}
	return targets;
}

/** Contiguous readings weighted by actual text. Exclude figure-only pages; when a
 * long deck gets just a few questions, sample several parts of the deck. */
function passages(pages: StoredMarkdownPage[], wanted: number) {
	const groups: StoredMarkdownPage[][] = [];
	const total = pages.reduce((sum, p) => sum + p.text.length, 0);
	const count = Math.min(
		pages.length,
		Math.max(
			Math.ceil(total / 12500),
			Math.min(Math.ceil(total / 1850), Math.ceil(wanted / SECTION_SIZE))
		)
	);
	if (!count) return groups;
	let chars = 0;
	for (const p of pages) {
		const previous = groups.at(-1);
		if (
			!previous ||
			chars + p.text.length / 2 > (total * groups.length) / count ||
			previous.length >= 24
		)
			groups.push([p]);
		else previous.push(p);
		chars += p.text.length;
	}
	return groups;
}

/** Two types may share a reading only if the curator allowed the exact same
 * pages. The worker still checks each individual citation against its own slot. */
export function sectionPlan(
	input: ContrastInput,
	targets = sectionTargets(input.counts, 0),
	offset = 0
) {
	const permitted = supportScope(input);
	const pages = readablePages(input.pages);
	if (!pages.length)
		throw Error(
			'No usable text on the selected pages. Choose pages with explicit teaching points.'
		);
	const scopes = new Map<string, QuestionType[]>();
	for (const type of [...questionTypes].reverse()) {
		if (!targets[type] || !permitted[type].length) continue;
		const scope = permitted[type].join(',');
		scopes.set(scope, [...(scopes.get(scope) ?? []), type]);
	}
	const objectives: Objective[] = [];
	for (const types of scopes.values()) {
		const wanted = types.reduce((sum, t) => sum + targets[t], 0);
		const allowed = new Set(permitted[types[0]]);
		const groups = passages(
			pages.filter((p) => allowed.has(p.pageNumber)),
			wanted
		);
		const load = groups.map(() => 0);
		const chars = groups.map((g) => g.reduce((sum, p) => sum + p.text.length, 0));
		const limits = chars.map((n) => Math.min(SECTION_SIZE, Math.ceil(n / 360)));
		let spaces = limits.reduce((sum, n) => sum + n, 0);
		const quotas = emptyCounts();
		// A spare clinical assignment must not crowd out a requested Learn item on a short reading.
		for (const demand of [input.counts, targets]) {
			while (spaces) {
				const eligible = types.filter((t) => quotas[t] < Math.min(demand[t], targets[t]));
				if (!eligible.length) break;
				for (const t of eligible) {
					if (!spaces) break;
					quotas[t]++;
					spaces--;
				}
			}
		}
		for (const type of types) {
			const topics = input.topics?.filter(
				(t) => !t.suggestedTypes || t.suggestedTypes.includes(type)
			);
			const assigned = groups.map(() => 0);
			for (let i = 0; i < quotas[type]; i++) {
				const ideal =
					(Math.floor(((i + 0.5) * groups.length) / quotas[type]) + offset) % groups.length;
				let best = -1,
					score = Infinity;
				for (let j = 0; j < groups.length; j++) {
					if (load[j] >= limits[j]) continue;
					const distance = Math.abs(j - ideal);
					const value =
						assigned[j] +
						load[j] / SECTION_SIZE +
						Math.min(distance, groups.length - distance) / groups.length;
					if (value < score) {
						score = value;
						best = j;
					}
				}
				if (best < 0) break;
				assigned[best]++;
				load[best]++;
				const ids = groups[best].map((p) => p.pageNumber);
				const titles = topics
					?.filter((t) => t.pageNumbers.some((p) => ids.includes(p)))
					.map((t) => t.title);
				const title = 'Pages ' + ids[0] + '–' + ids.at(-1);
				objectives.push({
					type,
					pages: ids,
					title,
					section: true,
					objective:
						'Select a distinct ' +
						type +
						' decision in ' +
						title +
						(titles?.length ? ' about ' + cleanPlainText(titles.join(', '), 280) : '')
				});
			}
		}
	}
	return objectives;
}
