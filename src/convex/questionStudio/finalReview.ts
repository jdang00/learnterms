import { v, type Infer } from 'convex/values';
import { internal } from '../_generated/api';
import { internalAction, internalMutation } from '../_generated/server';
import { jobVersion, HARNESS_VERSION } from './version';
import { meteredCaller } from './accounting';
import { runDuration } from './coverage';
import { finishProduction } from './completion';
import { expireIfDue } from './deadline';
import { inspectDrafts, checkedSuggestions, type EditorialCheck } from './editorial';
import { checkedRevisions, type Revision } from './revisions';
import type { QualityCaller } from './quality';
import { candidateRows } from './inventory';
import { insertGenerationJobEvent } from './jobRows';
import { retryConflict } from './retry';
import { MAX_GENERATED_QUESTIONS, type GenerationJobSnapshot } from './shared';

const resultValidator = v.object({
	id: v.string(),
	note: v.optional(v.string()),
	uncertainAnswer: v.optional(v.boolean()),
	uncertainEvidence: v.optional(v.boolean()),
	suggestion: v.optional(v.string()),
	stem: v.optional(v.string()),
	options: v.optional(v.array(v.string()))
});

export const check = internalAction({
	args: { jobId: v.id('questionStudioJobs'), clerkUserId: v.string() },
	returns: v.null(),
	handler: async (ctx, { jobId, clerkUserId }): Promise<null> => {
		const job: GenerationJobSnapshot | null = await ctx.runQuery(
			internal.questionStudio.jobs.getGenerationJobInternal,
			{ jobId }
		);
		if (!job?.production?.editorial || job.status !== 'running' || job.dismissedAt) return null;
		const deadline = Math.min(
			job.createdAt + runDuration(job.requestedCount) - 5000,
			Date.now() + 100_000
		);
		const meter = meteredCaller(ctx, {
			jobId,
			clerkUserId,
			workerIndex: -3,
			deadline,
			harnessVersion: jobVersion(job)
		});
		let left = job.production.budgetUsd - job.production.reservedUsd - (job.usage?.costUsd ?? 0);
		const call: QualityCaller = async (request) => {
			const result = await meter(request);
			left -= result.costUsd ?? left;
			return result;
		};
		const notes: EditorialCheck[] = [];
		const compact = jobVersion(job) === HARNESS_VERSION;
		const batchSize = compact ? 5 : 4;
		let cursor = 0;
		async function readBatch() {
			while (job && cursor < job.candidates.length && Date.now() < deadline - 8_000) {
				const batch = job.candidates.slice(cursor, cursor + batchSize);
				cursor += batchSize;
				try {
					const checks = await inspectDrafts(batch, call, compact);
					notes.push(...checks.filter((c) => c.issue !== 'incomplete'));
				} catch {
					// A missed check is recorded in the total, never as an approval.
				}
			}
		}
		await Promise.all(
			Array.from({ length: Math.min(8, Math.ceil(job.candidates.length / batchSize)) }, readBatch)
		);
		const suggestions = new Map<string, Revision>();
		const room = compact ? 0 : Math.min(5, Math.floor(left / 0.3));
		if (room > 0 && Date.now() < deadline - 32_000) {
			const proposed = notes
				.filter((n) => !['answer', 'none', 'incomplete'].includes(n.issue))
				.sort((a, b) => Number(b.issue === 'unsupported') - Number(a.issue === 'unsupported'));
			// Optional repairs cannot take away the flags when a model times out.
			await Promise.allSettled(
				Array.from({ length: Math.min(room, Math.ceil(proposed.length / 3)) }, async (_, i) => {
					const accepted = await checkedRevisions(
						job.candidates,
						proposed.slice(i * 3, i * 3 + 3),
						call
					);
					for (const [id, revision] of accepted) suggestions.set(id, revision);
				})
			);
		} else if (left >= 0.09 && Date.now() < deadline - 10_000) {
			const proposed = notes.filter((n) => n.replacement).slice(0, 3);
			const accepted = await checkedSuggestions(job.candidates, proposed, call);
			for (const [id, rationale] of accepted) suggestions.set(id, { rationale });
		}
		const results: Infer<typeof resultValidator>[] = notes.map((n) =>
			n.issue === 'none'
				? { id: n.id }
				: {
						id: n.id,
						note: n.note,
						uncertainAnswer: n.issue === 'answer',
						uncertainEvidence: n.issue === 'unsupported',
						suggestion: suggestions.get(n.id)?.rationale,
						stem: suggestions.get(n.id)?.stem,
						options: suggestions.get(n.id)?.options
					}
		);
		await retryConflict(() =>
			ctx.runMutation(internal.questionStudio.finalReview.complete, { jobId, results })
		);
		return null;
	}
});

export const complete = internalMutation({
	args: { jobId: v.id('questionStudioJobs'), results: v.array(resultValidator) },
	returns: v.null(),
	handler: async (ctx, { jobId, results }) => {
		const job = await ctx.db.get(jobId);
		const p = job?.production;
		if (
			!job ||
			job.status !== 'running' ||
			job.dismissedAt ||
			!p?.editorial ||
			(await expireIfDue(ctx, job))
		)
			return null;
		const rows = await candidateRows(ctx, jobId);
		const reviews = await ctx.db
			.query('questionStudioJobReviews')
			.withIndex('by_jobId_candidateIndex', (q) =>
				q.eq('jobId', jobId).lt('candidateIndex', MAX_GENERATED_QUESTIONS)
			)
			.take(MAX_GENERATED_QUESTIONS);
		const flaggedIndexes: number[] = [];
		let checked = 0,
			suggestions = 0;
		for (const row of rows) {
			const [result, duplicate] = results.filter((r) => r.id === row.candidate.topicId);
			const record = reviews.find((r) => r.candidateIndex === row.index);
			if (!result || duplicate || !record) continue;
			checked++;
			if (!result.note) continue;
			flaggedIndexes.push(row.index);
			if (result.suggestion) suggestions++;
			await ctx.db.patch(record._id, {
				review: {
					...record.review,
					verdict: 'revise',
					sourceSupport: result.uncertainEvidence ? 'partial' : record.review.sourceSupport,
					answerQuality: result.uncertainAnswer ? 'ambiguous' : record.review.answerQuality,
					editorialNote: result.note,
					reasons: [result.note, ...record.review.reasons],
					revisedRationale: result.suggestion,
					revisedStem: result.stem,
					revisedOptions: result.options
				}
			});
		}
		const editorial = { ...p.editorial, checked, flaggedIndexes, suggestions };
		await insertGenerationJobEvent(ctx, job, {
			at: Date.now(),
			label: 'Editorial notes',
			detail:
				checked +
				' of ' +
				rows.length +
				' checked. ' +
				flaggedIndexes.length +
				' flagged for your review. ' +
				suggestions +
				(suggestions === 1
					? ' suggested revision passed the separate evidence check.'
					: ' suggested revisions passed the separate evidence check.')
		});
		await finishProduction(
			ctx,
			{ ...job, production: { ...p, editorial } },
			editorial.finishReason
		);
		return null;
	}
});
