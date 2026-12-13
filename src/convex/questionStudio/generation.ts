import { v } from 'convex/values';
import { internal } from '../_generated/api';
import { action } from '../_generated/server';
import { scopeValidator } from './validators';
import { validateCounts } from './planning';
import type { QueuedGenerationResult } from './shared';

export const generateCandidates = action({
	args: {
		...scopeValidator.fields,
		documentId: v.id('contentLib'),
		moduleId: v.id('module'),
		counts: v.object({ learn: v.number(), clinical: v.number(), criticalThinking: v.number() }),
		jobId: v.optional(v.id('questionStudioJobs'))
	},
	returns: v.object({ requestedCount: v.number(), workerCount: v.number(), queued: v.boolean() }),
	handler: async (
		ctx,
		{ jobId, moduleId, documentId, counts, ...scope }
	): Promise<QueuedGenerationResult> => {
		const identity = await ctx.auth.getUserIdentity();
		if (!identity) throw Error('Unauthorized');
		if (!jobId) throw Error('A generation job is required.');
		const { total } = validateCounts(counts);
		await ctx.runMutation(internal.questionStudio.workflow.launch, {
			jobId,
			clerkUserId: identity.subject,
			moduleId,
			documentId,
			counts,
			scope
		});
		return { requestedCount: total, workerCount: 0, queued: true };
	}
});
