import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type {
	BetaMessageParam,
	BetaTool,
	BetaToolResultBlockParam
} from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { z } from 'zod/v4';
import type { AgentTurnRequest, AgentTurnResult } from '../questionStudio/provider';
import {
	distractorIssues,
	extractQuotes,
	formatPageList,
	rationaleStyleIssues,
	unsupportedQuotes
} from './checks';
import type { AssistResult, AssistStep } from './validators';
import type { AssistInput } from './validators';

export type AssistDocument = { alias: string; title: string };
export type AssistHit = { alias: string; title: string; page: number; text: string };
export type AssistTools = {
	search: (query: string, aliases?: string[]) => Promise<AssistHit[]>;
	readPages: (alias: string, pages: number[]) => Promise<{ pages: number[]; text: string }>;
};

const searchInput = z.object({
	query: z.string().describe('A focused search, such as a drug, mechanism or finding.'),
	documents: z
		.array(z.string())
		.optional()
		.describe('Document IDs (D1, D2…) to search. Leave out to search the most likely ones.')
});
const readInput = z.object({
	document: z.string().describe('Document ID, such as D1.'),
	pages: z.array(z.number().int()).describe('Up to four page numbers.')
});
const submitInput = z.object({
	distractors: z.array(z.string()),
	rationaleMode: z.enum(['append', 'replace', 'keep']),
	rationale: z.string(),
	sources: z
		.array(
			z.object({
				document: z.string().describe('Document ID, such as D1.'),
				pages: z.array(z.number().int()).describe('One to four supporting pages.')
			})
		)
		.describe('Supporting documents, strongest first; up to three. Empty when nothing fits.'),
	coverage: z.enum(['full', 'partial', 'none'])
});
type Submission = z.infer<typeof submitInput>;

const tool = (name: string, description: string, schema: z.ZodType, strict = false): BetaTool => ({
	name,
	description,
	...(strict ? { strict: true } : {}),
	input_schema: betaZodOutputFormat(schema).schema as BetaTool['input_schema']
});
const SEARCH_TOOL = tool(
	'search_course_material',
	'Search the indexed course documents. Returns matching passages with their document and page.',
	searchInput
);
const READ_TOOL = tool(
	'read_pages',
	'Read whole pages of one document when a search hit is cut off.',
	readInput
);
const SUBMIT_TOOL = tool(
	'submit_draft',
	'Submit the new wrong options, the rationale and the sources. Quotes and wording are checked; a rejected draft comes back once with reasons.',
	submitInput,
	true
);

const MAX_SEARCHES = 3;
const MAX_SOURCES = 3;
const MAX_SOURCE_PAGES = 4;
const MAX_READS = 2;
const MAX_HIT_CHARS = 1400;

/** "Lecture 7 · p. 52, 53" per document, in hit order. */
export function hitLabels(hits: AssistHit[]) {
	const pages = new Map<string, number[]>();
	for (const hit of hits) pages.set(hit.title, [...(pages.get(hit.title) ?? []), hit.page]);
	return [...pages].map(([title, list]) => `${title} · p. ${formatPageList(list)}`);
}

export function formatHits(hits: AssistHit[]) {
	return hits
		.map(
			(hit) => `[${hit.alias} p.${hit.page} · ${hit.title}]\n${hit.text.slice(0, MAX_HIT_CHARS)}`
		)
		.join('\n\n');
}

/** The same problem, said to the curator instead of the model. */
function curatorNote(issue: string) {
	if (issue.startsWith('Write exactly')) return 'Wrote the wrong number of options';
	if (issue.includes('repeats an option')) return issue.replace(' Use a real alternative.', '');
	if (issue.includes('all/none option')) return 'Used an all/none option';
	if (issue.includes('mentions the slides')) return 'Mentioned the source instead of stating facts';
	if (issue.includes("it's not X")) return 'Used an “it’s not X, it’s Y” sentence';
	if (issue.includes('rationale is empty')) return 'Left the rationale empty';
	return issue;
}

export type AssistLoopOptions = {
	input: AssistInput;
	documents: AssistDocument[];
	system: string;
	firstMessage: string;
	initialHits: AssistHit[];
	model: string;
	turn: (request: AgentTurnRequest) => Promise<AgentTurnResult>;
	tools: AssistTools;
	onStep: (step: AssistStep) => Promise<void>;
	/** Epoch ms; no new turn starts after it. */
	deadline: number;
	maxTurns?: number;
};

export type AssistOutcome = {
	result: Omit<AssistResult, 'source' | 'sources'> & {
		sources?: Array<{ alias: string; pageNumbers: number[] }>;
	};
	turns: AgentTurnResult[];
};

/** Searches, drafts and checks one question. Throws when the model never submits. */
export async function runAssistLoop(options: AssistLoopOptions): Promise<AssistOutcome> {
	const { input } = options;
	const turns: AgentTurnResult[] = [];
	const seenPages = new Map<string, Set<number>>();
	const hitOrder: AssistHit[] = [];
	let corpus = '';
	const remember = (alias: string, page: number, text: string) => {
		if (!seenPages.has(alias)) seenPages.set(alias, new Set());
		seenPages.get(alias)!.add(page);
		corpus += `\n${text}`;
	};
	for (const hit of options.initialHits) {
		remember(hit.alias, hit.page, hit.text);
		hitOrder.push(hit);
	}
	const titleOf = (alias: string) =>
		options.documents.find((doc) => doc.alias === alias)?.title ?? alias;

	let searches = 0;
	let reads = 0;
	let rejections = 0;
	let revisionNotes: string[] = [];
	let final: AssistOutcome['result'] | null = null;
	const writeLabel =
		input.distractorCount > 0
			? `Writing ${input.distractorCount} option${input.distractorCount === 1 ? '' : 's'} and the rationale`
			: 'Writing the rationale';

	const review = (submission: Submission) => {
		const distractors =
			input.distractorCount > 0
				? submission.distractors.map((option) => option.trim().slice(0, 300))
				: [];
		let mode = submission.rationaleMode;
		let rationale = submission.rationale.trim();
		const existing = input.rationale.trim();
		if (!existing && mode !== 'replace') mode = 'replace';
		if (mode === 'append' && existing && rationale.startsWith(existing))
			rationale = rationale.slice(existing.length).trim();
		if (mode === 'keep') rationale = '';
		const issues = [
			...(input.distractorCount > 0
				? distractorIssues(distractors, input.distractorCount, [...input.correct, ...input.wrong])
				: []),
			...rationaleStyleIssues(rationale)
		];
		if (mode === 'replace' && !rationale) issues.push('The rationale is empty.');
		const badQuotes = unsupportedQuotes(rationale, corpus);
		const notes = [
			...issues.map(curatorNote),
			...badQuotes.map((quote) => `Quote didn’t match the material: “${quote}”`)
		];
		if (badQuotes.length)
			issues.push(
				`These quotes are not word for word in the material you were shown: ${badQuotes
					.map((quote) => `"${quote}"`)
					.join('; ')}. Copy the exact wording from one line, or drop the quote marks.`
			);

		// Pages must be ones the agent saw; otherwise fall back to that document's search hits.
		const sources: Array<{ alias: string; pageNumbers: number[] }> = [];
		for (const entry of submission.sources) {
			const alias = entry.document.trim().toUpperCase();
			if (sources.length >= MAX_SOURCES || sources.some((source) => source.alias === alias))
				continue;
			if (!options.documents.some((doc) => doc.alias === alias)) continue;
			const known = seenPages.get(alias);
			const pages = known ? entry.pages.filter((page) => known.has(page)) : [];
			const fallback = hitOrder.filter((hit) => hit.alias === alias).map((hit) => hit.page);
			const chosen = [...new Set(pages.length ? pages : fallback.slice(0, 2))]
				.slice(0, MAX_SOURCE_PAGES)
				.sort((a, b) => a - b);
			if (chosen.length) sources.push({ alias, pageNumbers: chosen });
		}
		return {
			issues,
			notes,
			result: {
				distractors,
				rationaleMode: mode,
				rationale,
				coverage: submission.coverage,
				quotes: extractQuotes(rationale),
				unverifiedQuotes: badQuotes,
				...(sources.length ? { sources } : {})
			}
		};
	};

	const runTool = async (name: string, raw: unknown): Promise<string> => {
		if (name === 'search_course_material') {
			const { query, documents } = searchInput.parse(raw);
			if (++searches > MAX_SEARCHES) return 'Search budget used. Submit with what you have.';
			const id = `search-${searches}`;
			await options.onStep({ id, kind: 'search', label: `Searching “${query}”`, status: 'active' });
			const hits = await options.tools.search(
				query,
				documents?.map((alias) => alias.trim().toUpperCase())
			);
			for (const hit of hits) {
				remember(hit.alias, hit.page, hit.text);
				hitOrder.push(hit);
			}
			await options.onStep({
				id,
				kind: 'search',
				label: `Searched “${query}”`,
				detail: `${hits.length} ${hits.length === 1 ? 'match' : 'matches'}`,
				items: hitLabels(hits),
				status: 'done'
			});
			return hits.length ? formatHits(hits) : 'No matches.';
		}
		if (name === 'read_pages') {
			const { document, pages } = readInput.parse(raw);
			const alias = document.trim().toUpperCase();
			if (++reads > MAX_READS) return 'Reading budget used. Submit with what you have.';
			const id = `read-${reads}`;
			const wanted = [...new Set(pages)].slice(0, 4);
			await options.onStep({
				id,
				kind: 'read',
				label: `Reading ${titleOf(alias)}`,
				detail: `p. ${formatPageList(wanted)}`,
				status: 'active'
			});
			const read = await options.tools.readPages(alias, wanted);
			for (const page of read.pages) remember(alias, page, '');
			corpus += `\n${read.text}`;
			await options.onStep({
				id,
				kind: 'read',
				label: `Read ${titleOf(alias)}`,
				detail: read.pages.length ? `p. ${formatPageList(read.pages)}` : undefined,
				status: 'done'
			});
			return read.text || 'Those pages have no text.';
		}
		if (name === 'submit_draft') {
			const submission = submitInput.parse(raw);
			const { issues, notes, result } = review(submission);
			if (issues.length && rejections === 0) {
				rejections++;
				revisionNotes = notes;
				await options.onStep({
					id: 'check',
					kind: 'check',
					label: 'Revising',
					detail: issues.length === 1 ? '1 fix' : `${issues.length} fixes`,
					items: notes,
					status: 'active'
				});
				return `Not accepted yet:\n- ${issues.join('\n- ')}\nFix these and call submit_draft again.`;
			}
			if (rejections > 0)
				await options.onStep({
					id: 'check',
					kind: 'check',
					label: 'Revised',
					items: revisionNotes,
					status: 'done'
				});
			final = result;
			return 'Accepted.';
		}
		return `Unknown tool ${name}.`;
	};

	const messages: BetaMessageParam[] = [{ role: 'user', content: options.firstMessage }];
	const maxTurns = options.maxTurns ?? 5;
	await options.onStep({ id: 'write', kind: 'write', label: writeLabel, status: 'active' });
	for (let turn = 0; turn < maxTurns && !final; turn++) {
		const remaining = options.deadline - Date.now();
		if (turn > 0 && remaining < 8_000) break;
		// The last turns may only submit, so a run always ends with a draft.
		const mustSubmit = turn >= maxTurns - 2 || remaining < 30_000;
		const result = await options.turn({
			stage: 'assist',
			model: options.model,
			system: options.system,
			messages,
			tools: mustSubmit ? [SUBMIT_TOOL] : [SEARCH_TOOL, READ_TOOL, SUBMIT_TOOL],
			effort: 'low',
			maxOutputTokens: 6000,
			timeoutMs: Math.max(5_000, Math.min(60_000, remaining))
		});
		turns.push(result);
		const { message } = result;
		messages.push({ role: 'assistant', content: message.content });
		if (message.stop_reason === 'refusal') throw new Error('The model declined this question.');
		const uses = message.content.filter((block) => block.type === 'tool_use');
		if (!uses.length) {
			messages.push({
				role: 'user',
				content:
					message.stop_reason === 'max_tokens'
						? 'Your turn hit the output limit. Call submit_draft now with a shorter draft.'
						: 'Call submit_draft with your draft.'
			});
			continue;
		}
		const results: BetaToolResultBlockParam[] = [];
		for (const use of uses) {
			try {
				results.push({
					type: 'tool_result',
					tool_use_id: use.id,
					content: await runTool(use.name, use.input)
				});
			} catch (error) {
				results.push({
					type: 'tool_result',
					tool_use_id: use.id,
					is_error: true,
					content: error instanceof Error ? error.message.slice(0, 400) : 'Tool failed.'
				});
			}
		}
		messages.push({ role: 'user', content: results });
	}
	if (!final) throw new Error('AI assist stopped before it finished a draft. Try again.');
	const done = final as AssistOutcome['result'];
	await options.onStep({
		id: 'write',
		kind: 'write',
		label:
			done.distractors.length > 0
				? `Wrote ${done.distractors.length} option${done.distractors.length === 1 ? '' : 's'} and the rationale`
				: done.rationaleMode === 'keep'
					? 'Rationale already complete'
					: 'Wrote the rationale',
		status: 'done'
	});
	return { result: done, turns };
}
