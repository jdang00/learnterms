import { HARNESS_VERSION } from './version';
import { defineTable } from 'convex/server';
import { v } from 'convex/values';
export const questionStudioQuestionType = v.union(
	v.literal('learn'),
	v.literal('clinical'),
	v.literal('criticalThinking')
);

export const topicInputValidator = v.object({
	topicId: v.string(),
	title: v.string(),
	summary: v.string(),
	pageNumbers: v.array(v.number()),
	learningObjectives: v.array(v.string()),
	keyTerms: v.array(v.string()),
	suggestedTypes: v.optional(v.array(questionStudioQuestionType)),
	estimatedQuestionCapacity: v.number()
});

export const scopeValidator = v.object({
	topics: v.array(topicInputValidator),
	focusNotes: v.optional(v.string()),
	startPage: v.optional(v.number()),
	endPage: v.optional(v.number())
});

export const studioInputTable = defineTable({
	jobId: v.id('questionStudioJobs'),
	scope: scopeValidator
}).index('by_jobId', ['jobId']);

// Legacy fields remain optional so stored drafts and jobs stay readable.
export const questionStudioReasoningOrder = v.union(
	v.literal('first'),
	v.literal('second'),
	v.literal('third')
);

export const questionStudioSourceCitation = v.object({
	citationId: v.string(),
	pageNumber: v.number(),
	noteFile: v.string(),
	chunkTitle: v.string(),
	quote: v.optional(v.string()),
	anchor: v.optional(v.string()),
	chunkIndex: v.number()
});

export const questionStudioCandidate = v.object({
	priority: v.optional(v.union(v.literal('core'), v.literal('supporting'))),
	objective: v.optional(v.string()),
	type: v.literal('multiple_choice'),
	stem: v.string(),
	options: v.array(v.string()),
	correctAnswers: v.array(v.string()),
	rationale: v.string(),
	questionType: v.optional(questionStudioQuestionType),
	reasoningOrder: v.optional(questionStudioReasoningOrder),
	topicId: v.string(),
	topicTitle: v.string(),
	sourcePageNumbers: v.array(v.number()),
	sourceCitations: v.optional(v.array(questionStudioSourceCitation)),
	duplicateRisk: v.union(v.literal('low'), v.literal('medium'), v.literal('high')),
	similarQuestionIds: v.array(v.id('question')),
	cognitiveTemplate: v.optional(v.string()),
	metadata: v.object({
		model: v.string(),
		agentThreadId: v.optional(v.string()),
		jobId: v.optional(v.id('questionStudioJobs')),
		harnessVersion: v.optional(v.string()),
		reviewMode: v.optional(v.union(v.literal('local'), v.literal('independent'))),
		curatorEditedAt: v.optional(v.number()),
		curatorRevision: v.optional(v.number()),
		sourceDocumentId: v.id('contentLib')
	})
});

export const questionStudioCandidateReview = v.object({
	candidateIndex: v.number(),
	verdict: v.union(v.literal('accept'), v.literal('revise'), v.literal('reject')),
	reasons: v.array(v.string()),
	sourceSupport: v.union(v.literal('strong'), v.literal('partial'), v.literal('weak')),
	answerQuality: v.union(v.literal('clear'), v.literal('ambiguous')),
	revisedStem: v.optional(v.string()),
	revisedOptions: v.optional(v.array(v.string())),
	revisedRationale: v.optional(v.string()),
	editorialNote: v.optional(v.string())
});

export const questionStudioGenerationPlan = v.object({
	workerBatches: v.array(
		v.object({
			taskId: v.string(),
			label: v.string(),
			plannedCount: v.number(),
			questionType: v.optional(questionStudioQuestionType),
			reasoningOrder: v.optional(questionStudioReasoningOrder),
			topicCount: v.number(),
			topicTitles: v.array(v.string()),
			sourcePages: v.array(v.number()),
			cognitiveTemplate: v.optional(v.string()),
			targetObjective: v.optional(v.string())
		})
	),
	topicAllocations: v.array(
		v.object({
			taskId: v.string(),
			topicId: v.string(),
			topicTitle: v.string(),
			plannedCount: v.number(),
			questionType: v.optional(questionStudioQuestionType),
			reasoningOrder: v.optional(questionStudioReasoningOrder),
			sourcePages: v.array(v.number()),
			notes: v.string(),
			section: v.optional(v.boolean()),
			rewriteAdvice: v.optional(v.string())
		})
	),
	coverageNotes: v.array(v.string()),
	riskNotes: v.array(v.string())
});

export const questionStudioLoopProgress = v.object({
	enabled: v.boolean(),
	pass: v.union(v.literal('plan'), v.literal('draft'), v.literal('gate'), v.literal('done')),
	blueprintCount: v.optional(v.number()),
	blueprintSource: v.optional(v.union(v.literal('llm'), v.literal('fallback'))),
	gatePassedCount: v.optional(v.number()),
	gateRejectedCount: v.optional(v.number()),
	selectedCount: v.optional(v.number()),
	dedupedCount: v.optional(v.number())
});

export const questionStudioStageUsage = v.object({
	cachedInputTokens: v.optional(v.number()),
	cacheWriteTokens: v.optional(v.number()),
	stage: v.string(),
	calls: v.number(),
	failedCalls: v.number(),
	inputTokens: v.number(),
	outputTokens: v.number(),
	reasoningTokens: v.number(),
	costUsd: v.number(),
	costKnownCalls: v.number(),
	costEstimatedCalls: v.optional(v.number()),
	waitMsTotal: v.optional(v.number()),
	latencyMsTotal: v.number()
});

// Spend and latency accrued by the run's model calls, so the UI can report them live.
export const questionStudioJobUsage = v.object({
	lastCallAt: v.optional(v.number()),
	cachedInputTokens: v.optional(v.number()),
	cacheWriteTokens: v.optional(v.number()),
	calls: v.number(),
	failedCalls: v.number(),
	inputTokens: v.number(),
	outputTokens: v.number(),
	reasoningTokens: v.number(),
	costUsd: v.number(),
	costKnownCalls: v.number(),
	costEstimatedCalls: v.optional(v.number()),
	waitMsTotal: v.optional(v.number()),
	latencyMsTotal: v.number(),
	byStage: v.array(questionStudioStageUsage)
});

export const questionStudioWorkerState = v.object({
	index: v.number(),
	startedAt: v.number(),
	finishedAt: v.optional(v.number()),
	failed: v.optional(v.boolean()),
	draftedCount: v.optional(v.number())
});

export const objectiveValidator = v.object({
	title: v.string(),
	objective: v.string(),
	pages: v.array(v.number()),
	type: questionStudioQuestionType,
	section: v.optional(v.boolean()),
	rewriteAdvice: v.optional(v.string())
});

export const supportPagesValidator = v.object({
	learn: v.array(v.number()),
	clinical: v.array(v.number()),
	criticalThinking: v.array(v.number())
});
export const productionValidator = v.object({
	harnessVersion: v.optional(v.literal(HARNESS_VERSION)),
	workflowId: v.string(),
	supportPages: v.optional(supportPagesValidator),
	readingWeights: v.optional(v.array(v.number())),
	rescanned: v.optional(v.boolean()),
	round: v.number(),
	alternates: v.optional(v.number()),
	stopReason: v.optional(v.union(v.literal('budget'), v.literal('provider'))),
	attempted: v.number(),
	withheld: v.number(),
	screenedCount: v.optional(v.number()),
	coverageWarning: v.optional(v.string()),
	editorial: v.optional(
		v.object({
			finishReason: v.optional(v.string()),
			checked: v.number(),
			flaggedIndexes: v.array(v.number()),
			suggestions: v.number()
		})
	),
	budgetUsd: v.number(),
	reservedUsd: v.number(),
	reserve: v.array(objectiveValidator),
	focus: v.optional(v.string()),
	reasons: v.array(v.string()),
	selectedTopicIds: v.optional(v.array(v.string()))
});
