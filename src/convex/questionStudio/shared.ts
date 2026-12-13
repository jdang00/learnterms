import {
	questionStudioCandidate,
	questionStudioCandidateReview,
	questionStudioGenerationPlan,
	questionStudioReasoningOrder,
	questionStudioQuestionType
} from './validators';
import { createAnthropic, type AnthropicLanguageModelOptions } from '@ai-sdk/anthropic';
import { createOpenAI } from '@ai-sdk/openai';
import { v } from 'convex/values';
import { z } from 'zod/v4';
import type { Doc, Id } from '../_generated/dataModel';
import type { QuestionCounts, QuestionType } from './questionTypes';
import { CLAUDE_HAIKU, STAGE_MODELS } from '../aiModels';

export const SERVER_SIDE_FALLBACK_BETA = 'server-side-fallback-2026-07-01';

/** Adaptive thinking with an explicit effort; Sonnet and Opus also reroute safeguard declines. */
export function anthropicProviderOptions(
	model: string,
	effort: NonNullable<AnthropicLanguageModelOptions['effort']>
) {
	return {
		anthropic: {
			thinking: { type: 'adaptive' },
			effort,
			...(model === CLAUDE_HAIKU
				? {}
				: { fallbacks: 'default', anthropicBeta: [SERVER_SIDE_FALLBACK_BETA] })
		} satisfies AnthropicLanguageModelOptions
	};
}
export const QUESTION_STUDIO_MAPPING_PROVIDER_OPTIONS = anthropicProviderOptions(
	STAGE_MODELS.planning,
	'low'
);
export const questionStudioModelValidator = v.string();
export { MAX_GENERATED_QUESTIONS } from './questionTypes';
export const MAX_QUESTIONS_PER_MODULE = 150;
export const MAX_SOURCE_CHARS = 80_000;
export const MAX_WORKER_RAG_CHARS = 5_000;
export const MAX_REVIEW_REASON_CHARS = 320;
export const MAX_QUESTIONS_PER_WORKER = 3;
export const LEARN_QUESTIONS_PER_WORKER = 2;
// Separate model batch size from source-coverage groups.
export const LEARN_MODEL_BATCH_SIZE = 2;
export const LEARN_DRAFTING_EFFORT = 'medium' as const;
export const MAX_CONCURRENT_LEARN_WORKERS = 8;
export const MAX_CONCURRENT_QUESTION_WORKERS = 5;
export const MAX_JOB_EVENT_DETAIL_CHARS = 420;

export type ReasoningOrder = 'first' | 'second' | 'third';
export type DuplicateRisk = 'low' | 'medium' | 'high';

export type SourceCitation = {
	citationId: string;
	pageNumber: number;
	noteFile: string;
	chunkTitle: string;
	quote?: string;
	anchor?: string;
	chunkIndex: number;
};

export type TopicMapItem = {
	topicId: string;
	title: string;
	summary: string;
	pageNumbers: number[];
	learningObjectives: string[];
	keyTerms: string[];
	suggestedTypes?: QuestionType[];
	estimatedQuestionCapacity: number;
};

export type CandidateQuestion = {
	priority?: 'core' | 'supporting';
	type: 'multiple_choice';
	objective?: string;
	stem: string;
	options: string[];
	correctAnswers: string[];
	rationale: string;
	questionType?: QuestionType;
	reasoningOrder?: ReasoningOrder;
	topicId: string;
	topicTitle: string;
	sourcePageNumbers: number[];
	sourceCitations?: SourceCitation[];
	duplicateRisk: DuplicateRisk;
	similarQuestionIds: Id<'question'>[];
	cognitiveTemplate?: string;
	metadata: {
		model: string;
		agentThreadId?: string;
		jobId?: Id<'questionStudioJobs'>;
		harnessVersion?: string;
		reviewMode?: 'local' | 'independent';
		curatorEditedAt?: number;
		curatorRevision?: number;
		sourceDocumentId: Id<'contentLib'>;
	};
};

export type QuestionBlueprint = {
	slotId: string;
	topicId: string;
	questionType: QuestionType;
	cognitiveTemplate: string;
	targetObjective: string;
	distractorStrategy: string;
};

export type GenerationPlan = {
	workerBatches: Array<{
		taskId: string;
		label: string;
		plannedCount: number;
		questionType?: QuestionType;
		reasoningOrder?: ReasoningOrder;
		topicCount: number;
		topicTitles: string[];
		sourcePages: number[];
		cognitiveTemplate?: string;
		targetObjective?: string;
	}>;
	topicAllocations: Array<{
		taskId: string;
		topicId: string;
		topicTitle: string;
		plannedCount: number;
		questionType?: QuestionType;
		reasoningOrder?: ReasoningOrder;
		sourcePages: number[];
		notes: string;
		rewriteAdvice?: string;
		section?: boolean;
	}>;
	coverageNotes: string[];
	riskNotes: string[];
};

export type LiveWorkerTopicAllocation = {
	topic: TopicMapItem;
	plannedCount: number;
};

export type LiveWorkerTask = {
	taskId: string;
	topicAllocations: LiveWorkerTopicAllocation[];
	counts: QuestionCounts;
	plannedCount: number;
	questionType: QuestionType;
	blueprints?: QuestionBlueprint[];
	reservedConcepts?: string[];
};

export type CandidateReview = {
	candidateIndex: number;
	verdict: 'accept' | 'revise' | 'reject';
	reasons: string[];
	sourceSupport: 'strong' | 'partial' | 'weak';
	answerQuality: 'clear' | 'ambiguous';
	revisedStem?: string;
	revisedRationale?: string;
	editorialNote?: string;
};

export type JobEvent = {
	at: number;
	label: string;
	detail?: string;
};

export type GenerationJobSnapshot = Doc<'questionStudioJobs'> & {
	moduleTitle?: string;
	moduleClassId?: Id<'class'>;
	workerNotes?: string[];
	workerBatchCount?: number;
	candidates: CandidateQuestion[];
};

export type ExistingQuestionSummary = {
	objective?: string;
	_id: Id<'question'>;
	stem: string;
	options: string[];
	correctAnswers: string[];
	rationale?: string;
	status: string;
	searchText?: string;
	sourceDocumentId?: Id<'contentLib'>;
	sourcePageNumbers?: number[];
	sourceCitations?: SourceCitation[];
	topicTitle?: string;
	reasoningOrder?: ReasoningOrder;
	questionType?: QuestionType;
};

export type GenerationContext = {
	user: { _id: Id<'users'>; role?: 'dev' | 'admin' | 'curator'; cohortId?: Id<'cohort'> };
	document: Doc<'contentLib'>;
	module: Doc<'module'>;
	classDoc: Doc<'class'>;
	existingQuestions: ExistingQuestionSummary[];
	pendingCandidates?: CandidateQuestion[];
	reservedObjectives?: string[];
};

export type DocumentMappingContext = {
	user?: { _id: Id<'users'>; role?: 'dev' | 'admin' | 'curator'; cohortId?: Id<'cohort'> };
	document: Doc<'contentLib'>;
};

export type QueuedGenerationResult = {
	requestedCount: number;
	workerCount: number;
	queued: boolean;
};

export type StoredMarkdownPage = {
	pageNumber: number;
	text: string;
};

export type DocumentRagFilters = {
	sourceType: string;
	sourceDocumentId: string;
	pageNumber: string;
	chunkType: string;
};

export type DocumentRagMetadata = {
	cohortId: string;
	documentId: string;
	r2Key: string;
	sourceType: string;
	title: string;
	originalFileName?: string;
	mimeType?: string;
	pageCount: number;
	model: string;
	extractionProvider: string;
	extractionArtifactKeys?: string[];
};

export function anthropicProvider() {
	return createAnthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
}

export function assertAnthropicKey() {
	if (!process.env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY is not configured');
}

export function openRouter() {
	return createOpenAI({
		name: 'openrouter',
		baseURL: 'https://openrouter.ai/api/v1',
		apiKey: process.env.OPENROUTER_API_KEY ?? 'missing-openrouter-api-key',
		headers: {
			'X-OpenRouter-Title': 'LearnTerms Question Studio'
		}
	});
}

export function assertOpenRouterKey() {
	if (!process.env.OPENROUTER_API_KEY) {
		throw new Error('OPENROUTER_API_KEY is not configured');
	}
}

export const reasoningOrderValidator = questionStudioReasoningOrder;
export const questionTypeValidator = questionStudioQuestionType;
export const candidateValidator = questionStudioCandidate;

export const blueprintValidator = v.object({
	slotId: v.string(),
	topicId: v.string(),
	questionType: questionTypeValidator,
	cognitiveTemplate: v.string(),
	targetObjective: v.string(),
	distractorStrategy: v.string()
});

export const loopProgressValidator = v.object({
	enabled: v.optional(v.boolean()),
	pass: v.optional(
		v.union(v.literal('plan'), v.literal('draft'), v.literal('gate'), v.literal('done'))
	),
	blueprintCount: v.optional(v.number()),
	blueprintSource: v.optional(v.union(v.literal('llm'), v.literal('fallback'))),
	gatePassedCount: v.optional(v.number()),
	gateRejectedCount: v.optional(v.number()),
	selectedCount: v.optional(v.number()),
	dedupedCount: v.optional(v.number())
});

export const generationPlanValidator = questionStudioGenerationPlan;

export const candidateReviewValidator = questionStudioCandidateReview;

export const topicInputValidator = v.object({
	topicId: v.string(),
	title: v.string(),
	summary: v.string(),
	pageNumbers: v.array(v.number()),
	learningObjectives: v.array(v.string()),
	keyTerms: v.array(v.string()),
	suggestedTypes: v.optional(v.array(questionTypeValidator)),
	estimatedQuestionCapacity: v.number()
});

export const liveWorkerTaskValidator = v.object({
	taskId: v.string(),
	topicAllocations: v.array(
		v.object({
			topic: topicInputValidator,
			plannedCount: v.number()
		})
	),
	counts: v.object({
		learn: v.number(),
		clinical: v.number(),
		criticalThinking: v.number()
	}),
	plannedCount: v.number(),
	questionType: questionTypeValidator,
	blueprints: v.optional(v.array(blueprintValidator)),
	reservedConcepts: v.optional(v.array(v.string()))
});

// Lengths and counts are trimmed by clampTopic; caps here would reject otherwise usable maps.
export const topicMapSchema = z.object({
	topics: z
		.array(
			z.object({
				topicId: z.string(),
				title: z.string().min(1),
				summary: z.string(),
				pageNumbers: z.array(z.number()),
				learningObjectives: z.array(z.string()),
				keyTerms: z.array(z.string()),
				suggestedTypes: z.array(z.enum(['learn', 'clinical', 'criticalThinking'])),
				estimatedQuestionCapacity: z.number()
			})
		)
		.min(1)
});
