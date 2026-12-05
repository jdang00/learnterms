import { embed } from 'ai';
import { v } from 'convex/values';
import { internal } from '../_generated/api';
import type { Id } from '../_generated/dataModel';
import { internalAction, type ActionCtx } from '../_generated/server';
import { EMBEDDING_MODEL, STAGE_MODELS } from '../aiModels';
import { callAgentTurn } from '../questionStudio/provider';
import { captureTelemetry } from '../questionStudio/runtime';
import {
	assertAnthropicKey,
	assertOpenRouterKey,
	openRouter,
	type StoredMarkdownPage
} from '../questionStudio/shared';
import {
	documentNamespace,
	documentRag,
	loadMarkdownPages,
	pagesToPromptText
} from '../questionStudio/sourceRetrieval';
import { formatPageList } from './checks';
import { formatHits, hitLabels, runAssistLoop, type AssistHit } from './loop';
import { ASSIST_SYSTEM, formatAssistRequest } from './prompt';
import type { AssistStep } from './validators';

const RUN_BUDGET_MS = 100_000;
const INITIAL_DOCUMENTS = 8;
const TOOL_DOCUMENTS = 6;

type Candidate = { id: Id<'contentLib'>; title: string; alias: string; score: number };

// Index headers repeat the document and page on every chunk; the hit label already says both.
const CHUNK_HEADER = /^(Document|File|Page|Page section|Tables on page): .*$/gm;

// One embedding per query; vector scores compare across documents, where hybrid rank scores don't.
async function searchDocuments(
	ctx: ActionCtx,
	documents: Candidate[],
	query: string,
	limit: number
): Promise<AssistHit[]> {
	if (!documents.length) return [];
	const { embedding } = await embed({
		model: openRouter().embedding(EMBEDDING_MODEL),
		value: query.slice(0, 2000)
	});
	const results = await Promise.all(
		documents.map(async (doc) => {
			try {
				const search = await documentRag.search(ctx, {
					namespace: documentNamespace(doc.id),
					query: embedding,
					limit: 3,
					chunkContext: { before: 0, after: 1 },
					searchType: 'vector'
				});
				return search.results.flatMap((result) => {
					const page = Number(
						result.content.find((chunk) => chunk.metadata?.pageNumber)?.metadata?.pageNumber
					);
					if (!Number.isFinite(page) || page <= 0) return [];
					const text = result.content
						.map((chunk) => chunk.text.replace(CHUNK_HEADER, '').trim())
						.join('\n')
						.replace(/\n{3,}/g, '\n\n');
					return [{ alias: doc.alias, title: doc.title, page, text, score: result.score }];
				});
			} catch {
				return [];
			}
		})
	);
	const seen = new Set<string>();
	return results
		.flat()
		.sort((a, b) => b.score - a.score)
		.filter((hit) => {
			const key = `${hit.alias}:${hit.page}`;
			if (seen.has(key)) return false;
			seen.add(key);
			return true;
		})
		.slice(0, limit)
		.map(({ score: _score, ...hit }) => hit);
}

export const runQuestionAssist = internalAction({
	args: { runId: v.id('questionAssistRuns') },
	returns: v.null(),
	handler: async (ctx, { runId }) => {
		const started = Date.now();
		const deadline = started + RUN_BUDGET_MS;
		const model = STAGE_MODELS.assist;
		let costUsd = 0;
		const context = await ctx.runQuery(internal.questionAssist.runs.getRunContext, { runId });
		if (!context) return null;
		const step = (value: AssistStep) =>
			ctx.runMutation(internal.questionAssist.runs.recordStep, { runId, step: value });
		try {
			assertAnthropicKey();
			assertOpenRouterKey();
			const documents: Candidate[] = context.documents.map((doc, index) => ({
				...doc,
				alias: `D${index + 1}`
			}));
			const byAlias = new Map(documents.map((doc) => [doc.alias, doc]));

			// Without citations to go on, cast a wider first net.
			const firstNet = documents.slice(
				0,
				context.hasCitations ? INITIAL_DOCUMENTS : INITIAL_DOCUMENTS + 4
			);
			await step({
				id: 'search-0',
				kind: 'search',
				label: 'Searching course material',
				status: 'active'
			});
			const query = `${context.input.stem}\n${context.input.correct.join('; ')}`;
			const initialHits = firstNet.length ? await searchDocuments(ctx, firstNet, query, 8) : [];
			const hitsPerTitle = new Map<string, number>();
			for (const hit of initialHits)
				hitsPerTitle.set(hit.title, (hitsPerTitle.get(hit.title) ?? 0) + 1);
			const topTitles = [...hitsPerTitle.entries()]
				.sort((a, b) => b[1] - a[1])
				.slice(0, 2)
				.map(([title]) => title);
			await step({
				id: 'search-0',
				kind: 'search',
				label: initialHits.length
					? `Found ${initialHits.length} matching ${initialHits.length === 1 ? 'page' : 'pages'}`
					: documents.length
						? 'No matching pages'
						: 'No indexed documents for this class',
				detail: topTitles.join(', ') || undefined,
				items: initialHits.length ? hitLabels(initialHits) : undefined,
				status: initialHits.length ? 'done' : 'error'
			});

			const pageCache = new Map<string, Promise<StoredMarkdownPage[]>>();
			const outcome = await runAssistLoop({
				input: context.input,
				documents,
				system: ASSIST_SYSTEM,
				firstMessage: formatAssistRequest({
					input: context.input,
					className: context.className,
					moduleTitle: context.moduleTitle,
					documents: documents.map((doc) => ({
						alias: doc.alias,
						title: doc.title,
						pageCount: context.documents.find((d) => d.id === doc.id)?.pageCount
					})),
					examples: context.examples,
					initialHits: formatHits(initialHits)
				}),
				initialHits,
				model,
				deadline,
				onStep: async (value) => {
					await step(value);
				},
				turn: async (request) => {
					const result = await callAgentTurn(request, process.env.ANTHROPIC_API_KEY!);
					costUsd += result.costUsd ?? 0;
					return result;
				},
				tools: {
					search: (text, aliases) => {
						const chosen = aliases?.length
							? aliases.flatMap((alias) => byAlias.get(alias) ?? [])
							: documents.slice(0, TOOL_DOCUMENTS);
						return searchDocuments(ctx, chosen.slice(0, TOOL_DOCUMENTS), text, 6);
					},
					readPages: async (alias, pages) => {
						const doc = byAlias.get(alias);
						if (!doc) throw new Error(`Unknown document ${alias}.`);
						if (!pageCache.has(alias))
							pageCache.set(
								alias,
								ctx
									.runQuery(internal.ragKnowledgeInternal.getDocumentForRagIngestion, {
										documentId: doc.id
									})
									.then((full) => {
										if (!full) throw new Error('Document not found.');
										return loadMarkdownPages(full);
									})
							);
						const all = await pageCache.get(alias)!;
						const wanted = all.filter((page) => pages.includes(page.pageNumber));
						return {
							pages: wanted.map((page) => page.pageNumber),
							text: pagesToPromptText(wanted, 9000)
						};
					}
				}
			});

			const { source, ...result } = outcome.result;
			const sourceDoc = source ? byAlias.get(source.alias) : undefined;
			await ctx.runMutation(internal.questionAssist.runs.finishRun, {
				runId,
				model,
				costUsd,
				result: {
					...result,
					...(sourceDoc && source
						? {
								source: {
									sourceDocumentId: sourceDoc.id,
									sourceTitle: sourceDoc.title,
									sourcePageNumbers: source.pageNumbers
								}
							}
						: {})
				}
			});
			if (context.clerkUserId)
				await captureTelemetry(ctx, {
					event: 'question_assist_completed',
					distinctId: context.clerkUserId,
					properties: {
						ai_model: model,
						ai_total_cost_usd: costUsd,
						latency_ms: Date.now() - started,
						turns: outcome.turns.length,
						question_type: context.input.questionType,
						distractors: result.distractors.length,
						rationale_mode: result.rationaleMode,
						coverage: result.coverage,
						unverified_quotes: result.unverifiedQuotes.length,
						source_pages: sourceDoc && source ? formatPageList(source.pageNumbers) : null
					}
				});
		} catch (error) {
			console.error('Question assist failed', error);
			await ctx.runMutation(internal.questionAssist.runs.finishRun, {
				runId,
				model,
				costUsd,
				error:
					error instanceof Error && error.message.length < 200
						? error.message
						: 'AI assist failed. Try again.'
			});
		}
		return null;
	}
});
