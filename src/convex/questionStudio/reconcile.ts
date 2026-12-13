import { jobVersion } from './version';
import { readCourseCoverage, courseMatcher, includeCourseMatches } from './courseCoverage';
import { v } from 'convex/values';
import { internal } from '../_generated/api';
import { internalAction, internalMutation } from '../_generated/server';
import { meteredCaller } from './accounting';
import { choosePortfolio, runDuration } from './coverage';
import { expireIfDue } from './deadline';
import { candidateRows, MAX_QUEUE } from './inventory';
import { insertGenerationJobEvent } from './jobRows';
import { reviewCoverage } from './setReview';
import { retryConflict } from './retry';
import type { WorkerContext, GenerationJobSnapshot } from './shared';

export const reviewWave = internalAction({
	args: { jobId: v.id('questionStudioJobs'), clerkUserId: v.string() },
	returns: v.null(),
	handler: async (ctx, { jobId, clerkUserId }): Promise<null> => {
		const job: GenerationJobSnapshot | null = await ctx.runQuery(
			internal.questionStudio.jobs.getGenerationJobInternal,
			{ jobId, alternates: true }
		);
		if (!job?.production || job.status !== 'running' || job.dismissedAt) return null;
		const { round, screenedCount = 0 } = job.production;
		const fresh = job.candidates.slice(screenedCount);
		if (!fresh.length) return null;
		let removed: { topicId: string; reason: string }[] = [];
		let warning: string | undefined;
		try {
			const context: WorkerContext = await ctx.runQuery(
				internal.questionStudio.context.getWorkerContext,
				{
					jobId,
					clerkUserId,
					moduleId: job.moduleId,
					documentId: job.documentId,
					includeCourse: true
				}
			);
			const earlier = [...job.candidates.slice(0, screenedCount), ...context.exclusions];
			removed = await reviewCoverage(
				fresh,
				earlier,
				meteredCaller(ctx, {
					jobId,
					clerkUserId,
					deadline: job.createdAt + runDuration(job.requestedCount),
					workerIndex: -2,
					harnessVersion: jobVersion(job)
				})
			);
		} catch {
			warning =
				'The extra comparison across the whole set was incomplete. Inspect related topics before saving.';
		}
		await retryConflict(() =>
			ctx.runMutation(internal.questionStudio.reconcile.applyReview, {
				jobId,
				round,
				screenedCount,
				removed,
				warning
			})
		);
		return null;
	}
});

export const applyReview = internalMutation({
	args: {
		jobId: v.id('questionStudioJobs'),
		round: v.number(),
		screenedCount: v.number(),
		removed: v.array(v.object({ topicId: v.string(), reason: v.string() })),
		warning: v.optional(v.string())
	},
	returns: v.null(),
	handler: async (ctx, { jobId, round, screenedCount, removed, warning }) => {
		const job = await ctx.db.get(jobId);
		const p = job?.production;
		if (
			!job ||
			!p ||
			job.dismissedAt ||
			job.status !== 'running' ||
			round !== p.round ||
			screenedCount !== (p.screenedCount ?? 0) ||
			(await expireIfDue(ctx, job))
		)
			return null;
		const rows = await candidateRows(ctx, jobId, true);
		if (!job.requestedCounts) return null;
		const match = courseMatcher((await readCourseCoverage(ctx, job.moduleId)).items);
		const changed = new Set<string>();
		for (const row of rows.slice(screenedCount)) {
			const candidate = row.candidate;
			const result = match(candidate);
			if (!result.length) continue;
			if (result[0].risk === 'high') {
				removed.push({
					topicId: candidate.topicId,
					reason:
						'The same question and answer or teaching rule already appears in another module of this class.'
				});
			} else {
				const next = includeCourseMatches(
					{ risk: candidate.duplicateRisk, similarQuestionIds: candidate.similarQuestionIds },
					result
				);
				row.candidate = {
					...candidate,
					duplicateRisk: next.risk,
					similarQuestionIds: next.similarQuestionIds
				};
				changed.add(candidate.topicId);
			}
		}
		const repeatIds = new Set(removed.map((r) => r.topicId));
		const selected = choosePortfolio(
			rows
				.slice(screenedCount)
				.filter((r) => !repeatIds.has(r.candidate.topicId))
				.map((r) => r.candidate),
			rows.slice(0, screenedCount).map((r) => r.candidate),
			job.requestedCounts
		);
		let alternates = 0;
		const reviews = await ctx.db
			.query('questionStudioJobReviews')
			.withIndex('by_jobId_candidateIndex', (q) => q.eq('jobId', jobId))
			.take(MAX_QUEUE);
		const reasons: string[] = [];
		let index = 0;
		for (const row of rows) {
			const review = reviews.find((r) => r.candidateIndex === row.index);
			const cut =
				row.index >= screenedCount && removed.find((r) => r.topicId === row.candidate.topicId);
			if (row.index >= screenedCount && !selected.has(row.candidate.topicId)) {
				if (cut) reasons.push('Repeated coverage. ' + cut.reason);
				else alternates++;
				await ctx.db.delete(row._id);
				if (review) await ctx.db.delete(review._id);
				continue;
			}
			if (row.index !== index || changed.has(row.candidate.topicId)) {
				await ctx.db.patch(row._id, {
					index,
					...(changed.has(row.candidate.topicId) ? { candidate: row.candidate } : {})
				});
				if (review)
					await ctx.db.patch(review._id, {
						candidateIndex: index,
						review: { ...review.review, candidateIndex: index }
					});
			}
			index++;
		}
		const now = Date.now();
		await ctx.db.patch(jobId, {
			candidateCount: index,
			reviewCount: index,
			blockedDuplicateCount: (job.blockedDuplicateCount ?? 0) + reasons.length,
			updatedAt: Math.max(now, job.updatedAt + 1),
			production: {
				...p,
				screenedCount: index,
				alternates: (p.alternates ?? 0) + alternates,
				coverageWarning: warning ?? p.coverageWarning,
				withheld: p.withheld + reasons.length,
				reasons: [...reasons, ...p.reasons].slice(0, 12)
			}
		});
		await insertGenerationJobEvent(ctx, job, {
			at: now,
			label: 'Set comparison',
			detail:
				warning ??
				(reasons.length
					? reasons.join(' ')
					: alternates
						? alternates + ' extra drafts passed. Kept the requested mix with broader coverage.'
						: 'No further repeats found across the finished questions.')
		});
		return null;
	}
});
