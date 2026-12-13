// CLI tools for agents that cite course documents on questions (`bunx convex run questions/sourceTools:<fn>`).
import { syncManualLinks } from './documentLinks';
import { v } from 'convex/values';
import { internal } from '../_generated/api';
import type { Doc, Id } from '../_generated/dataModel';
import { internalAction, internalMutation, internalQuery } from '../_generated/server';
import { manualQuestionSource } from '../schema';
import { citedSources } from '../../lib/utils/questionSources';
import { topicOverlap, topicWords } from '../questionAssist/checks';
import { searchDocuments } from '../questionAssist/documentSearch';
import { loadMarkdownPages, pagesToPromptText } from '../questionStudio/sourceRetrieval';
import { validateManualSources, withManualSources } from './shared';

const SEARCH_DOCUMENTS = 12;
const MAX_READ_PAGES = 10;

const citableDocument = v.object({
	documentId: v.id('contentLib'),
	title: v.string(),
	pageCount: v.number(),
	searchable: v.boolean()
});

const isCitable = (doc: Doc<'contentLib'>) =>
	!doc.deletedAt &&
	doc.metadata?.storageProvider === 'r2' &&
	['indexed', 'mapped'].includes(doc.metadata?.ingestionStatus ?? '') &&
	Boolean(doc.metadata?.pageCount);

/** Documents a module's questions can cite, newest first. */
export const listSourceDocuments = internalQuery({
	args: { moduleId: v.id('module') },
	returns: v.array(citableDocument),
	handler: async (ctx, { moduleId }) => {
		const module = await ctx.db.get(moduleId);
		const classDoc = module ? await ctx.db.get(module.classId) : null;
		if (!classDoc) throw new Error('Module not found.');
		const documents = await ctx.db
			.query('contentLib')
			.withIndex('by_cohortId', (q) => q.eq('cohortId', classDoc.cohortId))
			.order('desc')
			.take(300);
		return documents.filter(isCitable).map((doc) => ({
			documentId: doc._id,
			title: doc.title,
			pageCount: doc.metadata?.pageCount ?? 0,
			searchable: Boolean(doc.metadata?.ragEntryId)
		}));
	}
});

/**
 * Pages that match a query across several documents, best first. Without `documentIds` it
 * searches the documents whose titles best match the query.
 */
export const findSourcePages = internalAction({
	args: {
		moduleId: v.id('module'),
		query: v.string(),
		documentIds: v.optional(v.array(v.id('contentLib'))),
		limit: v.optional(v.number())
	},
	returns: v.array(
		v.object({
			documentId: v.id('contentLib'),
			title: v.string(),
			page: v.number(),
			text: v.string()
		})
	),
	handler: async (ctx, args) => {
		const documents: Array<typeof citableDocument.type> = await ctx.runQuery(
			internal.questions.sourceTools.listSourceDocuments,
			{ moduleId: args.moduleId }
		);
		const searchable = documents.filter((doc) => doc.searchable);
		const queryWords = topicWords(args.query);
		const chosen = args.documentIds?.length
			? searchable.filter((doc) => args.documentIds!.includes(doc.documentId))
			: searchable
					.map((doc, index) => ({
						doc,
						score: topicOverlap(topicWords(doc.title), queryWords) - index / 1000
					}))
					.sort((a, b) => b.score - a.score)
					.map(({ doc }) => doc);
		const hits = await searchDocuments(
			ctx,
			chosen
				.slice(0, args.documentIds?.length ? 24 : SEARCH_DOCUMENTS)
				.map((doc) => ({ id: doc.documentId, title: doc.title, alias: doc.documentId })),
			args.query,
			Math.max(1, Math.min(20, Math.floor(args.limit ?? 8)))
		);
		return hits.map((hit) => ({
			documentId: hit.alias as Id<'contentLib'>,
			title: hit.title,
			page: hit.page,
			text: hit.text.slice(0, 800)
		}));
	}
});

/** Full text of up to ten pages, to confirm they support a question before citing them. */
export const readSourcePages = internalAction({
	args: { documentId: v.id('contentLib'), pages: v.array(v.number()) },
	returns: v.string(),
	handler: async (ctx, { documentId, pages }) => {
		const document = await ctx.runQuery(internal.ragKnowledgeInternal.getDocumentForRagIngestion, {
			documentId
		});
		if (!document) throw new Error('Document not found.');
		const wanted = new Set(pages.slice(0, MAX_READ_PAGES));
		const all = await loadMarkdownPages(document);
		return pagesToPromptText(
			all.filter((page) => wanted.has(page.pageNumber)),
			30_000
		);
	}
});

/** What a question cites now: the curator's list, or the AI citation with its quotes. */
export const getQuestionSources = internalQuery({
	args: { questionId: v.id('question') },
	handler: async (ctx, { questionId }) => {
		const question = await ctx.db.get(questionId);
		if (!question || question.deletedAt) throw new Error('Question not found.');
		return citedSources(question.metadata).map((source) => ({
			documentId: source.sourceDocumentId,
			title: source.sourceTitle,
			pages: source.sourcePageNumbers,
			quotes: source.sourceCitations.flatMap((citation) =>
				citation.quote ? [{ page: citation.pageNumber, quote: citation.quote }] : []
			)
		}));
	}
});

/**
 * Cites documents on a question. `add` (the default) keeps what it cites and merges pages into a
 * document it already cites; `replace` sets the whole list, and an empty list clears it.
 */
export const citeQuestionSources = internalMutation({
	args: {
		questionId: v.id('question'),
		sources: v.array(v.object({ documentId: v.id('contentLib'), pages: v.array(v.number()) })),
		mode: v.optional(v.union(v.literal('add'), v.literal('replace')))
	},
	returns: v.array(manualQuestionSource),
	handler: async (ctx, { questionId, sources, mode = 'add' }) => {
		const question = await ctx.db.get(questionId);
		if (!question || question.deletedAt) throw new Error('Question not found.');
		const current =
			mode === 'replace'
				? []
				: citedSources(question.metadata).map((source) => ({
						sourceDocumentId: source.sourceDocumentId,
						sourceTitle: source.sourceTitle,
						sourcePageNumbers: source.sourcePageNumbers
					}));
		const incoming = sources.map((source) => ({
			sourceDocumentId: source.documentId,
			sourceTitle: '',
			sourcePageNumbers: source.pages
		}));
		const validated = await validateManualSources(ctx, question.moduleId, [
			...current,
			...incoming
		]);
		const metadata = withManualSources(question.metadata, validated);
		await syncManualLinks(ctx, questionId, metadata);
		await ctx.db.patch(questionId, {
			metadata,
			updatedAt: Date.now()
		});
		return validated;
	}
});
