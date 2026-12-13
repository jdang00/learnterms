import type { Doc } from '../_generated/dataModel';
import type { MutationCtx } from '../_generated/server';
import { internal } from '../_generated/api';
import { candidateRows, MAX_QUEUE } from './inventory';
import { remainingCounts, shortfall, runDuration } from './coverage';
import { insertGenerationJobEvent } from './jobRows';
import { MAX_GENERATED_QUESTIONS } from './shared';
import { jobVersion } from './version';

/** Workers need full instructions only during a run. Keep the resulting decision and
 * evidence on the individual candidates, and the summary on the finished job. */
export function closePlan(job: Doc<'questionStudioJobs'>) {
	if (!job.production) return {};
	return {
		plan: job.plan && { ...job.plan, workerBatches: [], topicAllocations: [] },
		production: { ...job.production, reserve: [], readingWeights: undefined }
	};
}

/** Only offer an extra copy edit after the allocation loop. Leave the full budget
 * available to reach the target and keep screened drafts on a deadline. */
export async function queueFinalCheck(
	ctx: MutationCtx,
	job: Doc<'questionStudioJobs'>,
	enabled: boolean | undefined,
	count: number,
	reason?: string
) {
	const p = job.production;
	const left = (p?.budgetUsd ?? 0) - (p?.reservedUsd ?? 0) - (job.usage?.costUsd ?? 0);
	const now = Date.now();
	const time = job.createdAt + runDuration(job.requestedCount) - now;
	if (!enabled || !p || !count || p.stopReason || left < 0.15 + count * 0.011 || time < 25_000) {
		return finishProduction(ctx, job, reason);
	}
	const editorial = { finishReason: reason, checked: 0, flaggedIndexes: [], suggestions: 0 };
	await ctx.db.patch(job._id, {
		production: { ...p, editorial },
		updatedAt: now,
		statusText: 'Checking the finished set for weak choices and explanations.'
	});
	await insertGenerationJobEvent(ctx, job, {
		at: now,
		label: 'Final read',
		detail: 'Checking ' + count + ' drafts for points that need a curator’s attention.'
	});
}

export async function finishProduction(
	ctx: MutationCtx,
	job: Doc<'questionStudioJobs'>,
	reason?: string
) {
	if (!job.production || job.dismissedAt || job.status !== 'running' || !job.requestedCounts)
		return;
	const now = Date.now();
	const source = await ctx.db.get(job.documentId);
	const stale = !source || !!source.deletedAt || source.metadata?.indexedAt !== job.sourceIndexedAt;
	const all = await candidateRows(ctx, job._id, true);
	const rows = all.filter((r) => r.index < MAX_GENERATED_QUESTIONS);
	const n = stale ? 0 : rows.length;
	const missing = shortfall(
		remainingCounts(
			job.requestedCounts,
			rows.map((r) => r.candidate)
		)
	);
	const status = n ? 'ready' : 'failed';
	const statusText = stale
		? 'The source changed. Reload it and start again.'
		: missing
			? n +
				' of ' +
				job.requestedCount +
				' ready. Still needed — ' +
				missing +
				'. ' +
				(reason ?? 'No more distinct supported objectives. Select more material or adjust the mix.')
			: n + (n === 1 ? ' question ready for review.' : ' questions ready for review.');
	const production = {
		...job.production,
		reserve: [],
		alternates: (job.production.alternates ?? 0) + all.length - rows.length,
		coverageWarning:
			job.production.coverageWarning ??
			((job.production.screenedCount ?? 0) < n
				? 'The set comparison did not finish. Inspect related topics before saving.'
				: undefined)
	};
	if (stale || all.length > rows.length) {
		const reviews = await ctx.db
			.query('questionStudioJobReviews')
			.withIndex('by_jobId_candidateIndex', (q) => q.eq('jobId', job._id))
			.take(MAX_QUEUE);
		for (const row of all)
			if (stale || row.index >= MAX_GENERATED_QUESTIONS) await ctx.db.delete(row._id);
		for (const review of reviews)
			if (stale || review.candidateIndex >= MAX_GENERATED_QUESTIONS)
				await ctx.db.delete(review._id);
	}
	await ctx.db.patch(job._id, {
		...closePlan(job),
		status,
		statusText,
		completedAt: now,
		updatedAt: now,
		pending: n > 0,
		production,
		candidateCount: n,
		reviewCount: n,
		loop: {
			enabled: true,
			pass: 'done',
			blueprintCount: job.loop?.blueprintCount,
			blueprintSource: 'llm',
			gatePassedCount: n,
			gateRejectedCount: production.withheld,
			selectedCount: n,
			dedupedCount: job.blockedDuplicateCount
		}
	});
	await insertGenerationJobEvent(ctx, job, {
		at: now,
		label: n ? 'Ready' : 'Stopped',
		detail: statusText
	});
	const actor = await ctx.db.get(job.createdByUserId);
	const properties = {
		job_id: job._id,
		requested_count: job.requestedCount,
		accepted_count: n,
		attempted: production.attempted,
		withheld: production.withheld,
		rounds: production.round,
		latency_ms: now - job.createdAt,
		full_count: n === job.requestedCount,
		status,
		harness_version: jobVersion(job),
		model: job.model,
		model_calls: job.usage?.calls ?? 0,
		failed_calls: job.usage?.failedCalls ?? 0,
		cost_usd: job.usage?.costUsd ?? 0
	};
	for (const event of ['question_generation_completed', '$ai_trace'])
		await ctx.scheduler.runAfter(0, internal.aiTelemetry.capture, {
			event,
			distinctId: actor?.clerkUserId ?? String(job.createdByUserId),
			properties: {
				...properties,
				ai_trace_id: String(job._id),
				ai_span_id: String(job._id),
				ai_span_name: 'Question Studio generation',
				ai_latency: (now - job.createdAt) / 1000,
				ai_is_error: !n
			}
		});
}
