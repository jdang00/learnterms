import { NoObjectGeneratedError } from 'ai';
import { v } from 'convex/values';
import { internal } from '../_generated/api';
import type { Doc, Id } from '../_generated/dataModel';
import { internalAction } from '../_generated/server';
import { mappingPageGroups } from '../documentParsing';
import { clampTopic } from './planning';
import { MAPPING_INSTRUCTIONS } from './questionTypes';
import { createQuestionStudioAgent, questionStudioRateLimiter } from './runtime';
import type { TopicMapItem } from './shared';
import {
	QUESTION_STUDIO_MAPPING_PROVIDER_OPTIONS,
	assertAnthropicKey,
	topicMapSchema
} from './shared';
import { loadMarkdownPages, pagesToPromptText, selectPages } from './sourceRetrieval';
import { STAGE_MODELS } from '../aiModels';

export const MAPPING_VERSION = 'question-types-v4';
// Adaptive thinking shares this budget with the JSON answer.
const MAPPING_MAX_OUTPUT_TOKENS = 16000;
const MAX_TOPICS_PER_GROUP = 24;

export function describeMappingError(error: unknown, pageLabel: string) {
	if (NoObjectGeneratedError.isInstance(error)) {
		const reason =
			error.finishReason === 'length'
				? 'the response ran past its length limit'
				: 'the response was not a valid topic map';
		return `Mapping ${pageLabel} failed twice: ${reason}.`;
	}
	const message = error instanceof Error ? error.message : 'Topic mapping failed';
	return `Mapping ${pageLabel} failed: ${message}`;
}

export const autoMapIndexedDocument = internalAction({
	args: {
		documentId: v.id('contentLib'),
		sourceIndexedAt: v.optional(v.number()),
		triggeredByClerkUserId: v.optional(v.string())
	},
	returns: v.object({
		status: v.union(
			v.literal('cached'),
			v.literal('skipped'),
			v.literal('deferred'),
			v.literal('mapped')
		),
		topicMapId: v.optional(v.id('questionStudioTopicMaps')),
		topicCount: v.optional(v.number()),
		threadId: v.optional(v.string()),
		usage: v.optional(v.array(v.any()))
	}),
	handler: async (
		ctx,
		args
	): Promise<{
		status: 'cached' | 'skipped' | 'deferred' | 'mapped';
		topicMapId?: Id<'questionStudioTopicMaps'>;
		topicCount?: number;
		threadId?: string;
		usage?: unknown[];
	}> => {
		const document = (await ctx.runQuery(internal.ragKnowledgeInternal.getDocumentForRagIngestion, {
			documentId: args.documentId
		})) as Doc<'contentLib'> | null;

		if (!document || document.deletedAt) throw new Error('Document not found');
		const ingestionStatus = document.metadata?.ingestionStatus;
		if (
			document.metadata?.storageProvider !== 'r2' ||
			(ingestionStatus !== 'indexed' && ingestionStatus !== 'mapped') ||
			!document.metadata?.ragEntryId
		) {
			throw new Error('Only indexed or mapped R2 documents can be mapped');
		}

		const sourceIndexedAt = document.metadata?.indexedAt;
		if (args.sourceIndexedAt !== undefined && args.sourceIndexedAt !== sourceIndexedAt)
			return { status: 'skipped' };
		if (sourceIndexedAt === undefined)
			throw new Error('Source must finish indexing before mapping');
		const claim = await ctx.runMutation(
			internal.questionStudio.mappingState.claimDocumentTopicMapping,
			{
				documentId: args.documentId,
				sourceIndexedAt,
				triggeredByClerkUserId: args.triggeredByClerkUserId
			}
		);
		if (claim.status !== 'claimed') return { status: claim.status };
		try {
			const pages = selectPages(await loadMarkdownPages(document));
			const pageRange = {
				startPage: pages[0].pageNumber,
				endPage: pages[pages.length - 1].pageNumber
			};

			assertAnthropicKey();
			const agentUserId = args.triggeredByClerkUserId ?? `document:${args.documentId}`;
			const creator = args.triggeredByClerkUserId
				? await ctx.runQuery(internal.ragKnowledgeInternal.getUserForRagAccess, {
						clerkUserId: args.triggeredByClerkUserId
					})
				: null;

			const agent = createQuestionStudioAgent(STAGE_MODELS.planning);
			let threadId = '';
			const topics: TopicMapItem[] = [];
			const usage: unknown[] = [];
			for (const group of mappingPageGroups(pages)) {
				const thread = await agent.createThread(ctx, {
					userId: agentUserId,
					title: `Auto map document: ${document.title}`
				});
				threadId = thread.threadId;
				await questionStudioRateLimiter.limit(ctx, 'questionStudioTokenUsagePerUser', {
					key: agentUserId,
					count: group.reduce((n, p) => n + p.text.length, 0) + 10000,
					throws: true
				});
				const generate = () =>
					agent.generateObject(
						ctx,
						{ threadId, userId: agentUserId },
						{
							schema: topicMapSchema,
							providerOptions: QUESTION_STUDIO_MAPPING_PROVIDER_OPTIONS,
							maxOutputTokens: MAPPING_MAX_OUTPUT_TOKENS,
							maxRetries: 0,
							prompt: [
								MAPPING_INSTRUCTIONS,
								pagesToPromptText(group, Number.MAX_SAFE_INTEGER)
							].join('\n\n')
						},
						{ storageOptions: { saveMessages: 'none' } }
					);
				const pageLabel = `pages ${group[0].pageNumber}–${group[group.length - 1].pageNumber}`;
				let result: Awaited<ReturnType<typeof generate>>;
				try {
					result = await generate().catch((error) => {
						if (!NoObjectGeneratedError.isInstance(error)) throw error;
						return generate();
					});
				} catch (error) {
					throw new Error(describeMappingError(error, pageLabel));
				}
				const allowed = new Set(group.map((p) => p.pageNumber));
				for (const topic of result.object.topics.slice(0, MAX_TOPICS_PER_GROUP)) {
					const validPages = topic.pageNumbers.filter((p) => allowed.has(p));
					if (!validPages.length) continue;
					topics.push({
						...clampTopic(
							{
								...topic,
								pageNumbers: validPages,
								suggestedTypes: topic.suggestedTypes.length ? topic.suggestedTypes : undefined
							},
							group,
							topics.length
						),
						topicId: `topic-${topics.length + 1}`
					});
				}
				usage.push(result.usage);
			}
			const result = { usage };
			const topicMapId = (await ctx.runMutation(
				internal.questionStudio.mappingState.saveTopicMapForRange,
				{
					documentId: args.documentId,
					cohortId: document.cohortId,
					startPage: pageRange.startPage,
					endPage: pageRange.endPage,
					pageCount: pages.length,
					topics,
					model: STAGE_MODELS.planning,
					agentThreadId: threadId,
					sourceDocumentUpdatedAt: document.updatedAt,
					sourceIndexedAt: document.metadata?.indexedAt,
					createdByUserId: creator?._id
				}
			)) as Id<'questionStudioTopicMaps'>;
			return {
				status: 'mapped',
				topicMapId,
				topicCount: topics.length,
				threadId,
				usage: result.usage
			};
		} catch (error) {
			await ctx.runMutation(internal.questionStudio.mappingState.failDocumentTopicMapping, {
				documentId: args.documentId,
				sourceIndexedAt,
				error: error instanceof Error ? error.message : 'Topic mapping failed'
			});
			throw error;
		}
	}
});
