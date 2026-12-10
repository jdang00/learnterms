import { defineTable } from 'convex/server';
import { v } from 'convex/values';

// One saved print document renders as a test, an answer key or a study guide; the mode is not stored.
export const printSettingsValidator = v.object({
	paper: v.union(v.literal('letter'), v.literal('a4')),
	columns: v.union(v.literal(1), v.literal(2)),
	textSize: v.union(v.literal('small'), v.literal('medium'), v.literal('large')),
	subtitle: v.string(),
	dateLine: v.string(),
	instructions: v.string(),
	nameLine: v.boolean(),
	idLine: v.boolean(),
	points: v.number(),
	images: v.boolean(),
	findings: v.boolean(),
	rationales: v.boolean(),
	answerSheet: v.boolean(),
	responseLines: v.number(),
	// Optional: documents saved before A/B versions have neither.
	versions: v.optional(v.number()),
	shuffleChoices: v.optional(v.boolean())
});

export const MAX_PRINT_QUESTIONS = 300;
export const MAX_VERSIONS = 4;

export const printDocumentsTable = defineTable({
	classId: v.id('class'),
	cohortId: v.id('cohort'),
	createdBy: v.id('users'),
	title: v.string(),
	// Capped at MAX_PRINT_QUESTIONS; the order is the printed order.
	questionIds: v.array(v.id('question')),
	settings: printSettingsValidator,
	printedAt: v.optional(v.number()),
	updatedAt: v.number()
}).index('by_classId_updatedAt', ['classId', 'updatedAt']);
