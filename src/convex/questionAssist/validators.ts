import { defineTable } from 'convex/server';
import { v, type Infer } from 'convex/values';

export const assistQuestionType = v.union(
	v.literal('multiple_choice'),
	v.literal('true_false'),
	v.literal('fill_in_the_blank'),
	v.literal('matching')
);

export const assistInput = {
	questionType: assistQuestionType,
	/** Plain text of the stem. */
	stem: v.string(),
	/** Keyed answers; accepted answers for fill in the blank; "prompt → answer" pairs for matching. */
	correct: v.array(v.string()),
	/** Wrong options the curator already wrote, or unpaired answers for matching; they stay as they are. */
	wrong: v.array(v.string()),
	/** How many new wrong options to write. */
	distractorCount: v.number(),
	/** Plain text of whatever is in the rationale box. */
	rationale: v.string(),
	/** Documents the curator already cites; searched first. */
	sourceDocumentIds: v.optional(v.array(v.id('contentLib'))),
	/** Legacy single cited document. */
	sourceDocumentId: v.optional(v.id('contentLib'))
};
export const assistInputValidator = v.object(assistInput);
export type AssistInput = Infer<typeof assistInputValidator>;

export const assistStepValidator = v.object({
	id: v.string(),
	kind: v.union(v.literal('search'), v.literal('read'), v.literal('write'), v.literal('check')),
	label: v.string(),
	detail: v.optional(v.string()),
	/** Pages a search found, or what a revision fixed. */
	items: v.optional(v.array(v.string())),
	status: v.union(v.literal('active'), v.literal('done'), v.literal('error'))
});
export type AssistStep = Infer<typeof assistStepValidator>;

const assistSource = v.object({
	sourceDocumentId: v.id('contentLib'),
	sourceTitle: v.string(),
	sourcePageNumbers: v.array(v.number())
});

export const assistResultValidator = v.object({
	distractors: v.array(v.string()),
	/** append: add `rationale` after the curator's text. replace: use it instead. keep: leave the box alone. */
	rationaleMode: v.union(v.literal('append'), v.literal('replace'), v.literal('keep')),
	rationale: v.string(),
	/** Every document the draft draws on, strongest first. */
	sources: v.optional(v.array(assistSource)),
	/** Legacy single source on older runs. */
	source: v.optional(assistSource),
	coverage: v.union(v.literal('full'), v.literal('partial'), v.literal('none')),
	/** Every quoted phrase in the rationale. */
	quotes: v.optional(v.array(v.string())),
	/** Quotes that still didn't match the material after one fix. */
	unverifiedQuotes: v.array(v.string())
});
export type AssistResult = Infer<typeof assistResultValidator>;

export const questionAssistRunsTable = defineTable({
	userId: v.id('users'),
	moduleId: v.id('module'),
	status: v.union(v.literal('running'), v.literal('done'), v.literal('failed')),
	input: assistInputValidator,
	steps: v.array(assistStepValidator),
	result: v.optional(assistResultValidator),
	error: v.optional(v.string()),
	model: v.optional(v.string()),
	costUsd: v.optional(v.number()),
	startedAt: v.number(),
	finishedAt: v.optional(v.number())
}).index('by_userId', ['userId']);
