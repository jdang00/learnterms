import { v } from 'convex/values';
import { calculateRateLimit } from '@convex-dev/rate-limiter';
import { internalMutation } from '../_generated/server';
import { questionStudioRateLimiter } from './runtime';

/** Reserve both buckets atomically; a rejected global reservation must not charge the user. */
export const reserveGenerationTokens = internalMutation({
	args: {
		userId: v.string(),
		allowance: v.number(),
		jobId: v.optional(v.id('questionStudioJobs')),
		maxCost: v.optional(v.number()),
		waitForCapacity: v.optional(v.boolean())
	},
	returns: v.union(
		v.null(),
		v.object({ retryAfter: v.number(), stopped: v.optional(v.boolean()) })
	),
	handler: async (ctx, { userId, allowance, waitForCapacity, jobId, maxCost }) => {
		if (!Number.isSafeInteger(allowance) || allowance <= 0)
			throw new Error('Invalid token allowance');
		const job = jobId ? await ctx.db.get(jobId) : null;
		if (jobId) {
			if (!job?.production || job.status !== 'running' || job.dismissedAt)
				throw Error('Run no longer active.');
			const source = await ctx.db.get(job.documentId);
			if (!source || source.deletedAt || source.metadata?.indexedAt !== job.sourceIndexedAt)
				throw Error('Source changed during this run.');
			if (!maxCost || !Number.isFinite(maxCost) || maxCost < 0)
				throw Error('Invalid cost estimate.');
			if (job.production.stopReason) return { retryAfter: 0, stopped: true };
			const required = (job.usage?.costUsd ?? 0) + maxCost;
			if (required + job.production.reservedUsd > job.production.budgetUsd) {
				if (!waitForCapacity) throw Error('Run cost limit reached.');
				if (required <= job.production.budgetUsd) return { retryAfter: 1000 };
				await ctx.db.patch(jobId, { production: { ...job.production, stopReason: 'budget' } });
				return { retryAfter: 0, stopped: true };
			}
		}
		const perUser = jobId ? 'questionStudioGenerationTokens' : 'questionStudioTokenUsagePerUser';
		if (waitForCapacity) {
			const user = await questionStudioRateLimiter.check(ctx, perUser, {
				key: userId,
				count: allowance
			});
			const global = await questionStudioRateLimiter.check(ctx, 'questionStudioGlobalTokenUsage', {
				count: allowance
			});
			if (!user.ok || !global.ok)
				return { retryAfter: Math.max(user.retryAfter ?? 0, global.retryAfter ?? 0) };
		}
		if (job?.production && maxCost)
			await ctx.db.patch(job._id, {
				production: { ...job.production, reservedUsd: job.production.reservedUsd + maxCost }
			});
		await questionStudioRateLimiter.limit(ctx, perUser, {
			key: userId,
			count: allowance,
			throws: true
		});
		await questionStudioRateLimiter.limit(ctx, 'questionStudioGlobalTokenUsage', {
			count: allowance,
			throws: true
		});
		return null;
	}
});

/** Charge fresh input plus output. Unknown outcomes keep their reservation. */
export const settleGenerationTokens = internalMutation({
	args: {
		userId: v.string(),
		allowance: v.number(),
		actualTokens: v.number(),
		jobId: v.optional(v.id('questionStudioJobs'))
	},
	returns: v.null(),
	handler: async (ctx, { userId, allowance, actualTokens, jobId }) => {
		if (
			!Number.isSafeInteger(allowance) ||
			allowance <= 0 ||
			!Number.isSafeInteger(actualTokens) ||
			actualTokens < 0
		)
			throw new Error('Invalid token usage');
		const count = actualTokens - allowance;
		// A negative count returns unused allowance. An overage becomes debt for the next call.
		for (const name of [
			jobId ? 'questionStudioGenerationTokens' : 'questionStudioTokenUsagePerUser',
			'questionStudioGlobalTokenUsage'
		] as const) {
			const options = name !== 'questionStudioGlobalTokenUsage' ? { key: userId } : {};
			let adjustment = count;
			if (count < 0) {
				const state = await questionStudioRateLimiter.getValue(ctx, name, options);
				const current = calculateRateLimit(state, state.config, Date.now()).value;
				const capacity = state.config.capacity ?? state.config.rate;
				// Time may have refilled the bucket while the model ran; never refund past capacity.
				adjustment = Math.max(count, current - capacity);
			}
			await questionStudioRateLimiter.limit(ctx, name, {
				...options,
				count: adjustment,
				reserve: true
			});
		}
		return null;
	}
});
