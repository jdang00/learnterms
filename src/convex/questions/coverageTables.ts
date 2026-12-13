import { defineTable } from 'convex/server';
import { v } from 'convex/values';

export const questionDocumentLinks = defineTable({
	documentId: v.id('contentLib'),
	questionId: v.id('question')
})
	.index('by_document', ['documentId'])
	.index('by_question', ['questionId']);

// Compare a class without loading rich content, attachments or generated source passages.
export const questionDecisions = defineTable({
	moduleId: v.id('module'),
	questionId: v.id('question'),
	stem: v.string(),
	answer: v.string(),
	rationale: v.string(),
	objective: v.optional(v.string()),
	status: v.string()
})
	.index('by_module', ['moduleId'])
	.index('by_question', ['questionId']);
