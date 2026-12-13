import { v } from 'convex/values';
import { omit } from 'convex-helpers';
import { internal } from '../_generated/api';
import type { Id } from '../_generated/dataModel';
import { internalAction, type ActionCtx } from '../_generated/server';
import { meteredCaller } from './accounting';
import { planContrasts, sectionWindows, supportScope } from './contrastPlan';
import { planChains } from './chains';
import { planPaths } from './paths';
import { coordinatePlan } from './setReview';
import { findGaps } from './gapPlan';
import { coverageText, runDuration, remainingCounts, attemptLimit } from './coverage';
import { exactExcerpt } from './evidence';
import { draftBatch } from './draftBatch';
import { loadMarkdownPages, selectPages } from './sourceRetrieval';
import { selectedSourcePages } from './pageSelection';
import { clampTopic } from './planning';
import { jobVersion, HARNESS_VERSION } from './version';
import { sectionPlan } from './sectionPlan';
import { readingWeights } from './refill';
import { searchExemplars } from './exemplarBank';
import { exemplarTiers } from './exemplars';
import { retryConflict } from './retry';
import { captureTelemetry } from './runtime';
import type { CandidateQuestion, WorkerContext, GenerationJobSnapshot } from './shared';

const base = { jobId: v.id('questionStudioJobs'), clerkUserId: v.string() };
async function load(
	ctx: ActionCtx,
	args: { jobId: Id<'questionStudioJobs'>; clerkUserId: string },
	workerIndex: number
) {
	const { jobId, clerkUserId } = args;
	const job: GenerationJobSnapshot | null = await ctx.runQuery(
		internal.questionStudio.jobs.getGenerationJobInternal,
		{ jobId }
	);
	if (!job?.production || !job.requestedCounts || job.status !== 'running' || job.dismissedAt)
		return null;
	const context: WorkerContext = await ctx.runQuery(
		internal.questionStudio.context.getWorkerContext,
		{
			jobId,
			clerkUserId,
			moduleId: job.moduleId,
			documentId: job.documentId,
			includeCourse: workerIndex < 0
		}
	);
	if (job.sourceIndexedAt !== context.document.metadata?.indexedAt)
		throw Error('Source changed during this run.');
	const pages = await loadMarkdownPages(context.document);
	const avoid = [...context.exclusions, ...job.candidates.map(coverageText)];
	const caller = meteredCaller(ctx, {
		jobId,
		clerkUserId,
		deadline: job.createdAt + runDuration(job.requestedCount),
		workerIndex,
		harnessVersion: jobVersion(job)
	});
	return {
		job,
		context,
		pages,
		avoid,
		caller,
		counts: job.requestedCounts,
		focus: job.production.focus
	};
}

export const prepare = internalAction({
	args: {
		...base,
		refresh: v.optional(v.boolean()),
		early: v.optional(v.boolean())
	},
	returns: v.null(),
	handler: async (ctx, args): Promise<null> => {
		const data = await load(ctx, args, args.refresh ? -3 : -1);
		if (!data) return null;
		const { job, pages, counts, context, caller, avoid, focus } = data;
		const { refresh } = args;
		const compact = jobVersion(job) === HARNESS_VERSION;
		if (
			refresh &&
			(job.candidates.length >= job.requestedCount ||
				!job.production ||
				job.production.stopReason ||
				job.production.rescanned ||
				job.production.attempted >= attemptLimit(job.requestedCount) ||
				job.createdAt + runDuration(job.requestedCount) < Date.now() + 30000)
		)
			return null;
		if (args.early) {
			const missing = remainingCounts(counts, job.candidates);
			if (
				!Object.entries(missing).some(
					([type, n]) => n && !job.production?.reserve.some((r) => r.type === type)
				)
			)
				return null;
		}
		const scope = await ctx.runQuery(internal.questionStudio.workflow.readInput, {
			jobId: args.jobId
		});
		if (!scope) throw Error('The source selection is no longer available.');
		const byPage = job.sourceMode === 'pages';
		const selected = byPage
			? selectedSourcePages(pages, job.selectedPageNumbers ?? [])
			: selectPages(pages, scope.startPage, scope.endPage);
		const selectedSet = new Set(selected.map((p) => p.pageNumber));
		const topics = byPage
			? undefined
			: scope.topics
					.filter((t) => t.pageNumbers.some((p) => selectedSet.has(p)))
					.map((t, i) => clampTopic(t, selected, i));
		const allowed = new Set(topics?.flatMap((t) => t.pageNumbers));
		const scoped = byPage ? selected : selected.filter((p) => allowed.has(p.pageNumber));
		const input = {
			pages: scoped,
			counts,
			focus,
			topics,
			avoid: [...avoid, ...context.reservedObjectives]
		};
		if (refresh) {
			const topicsCovered = job.candidates.flatMap((c) => c.sourcePageNumbers);
			const remaining = remainingCounts(counts, job.candidates);
			const gapInput = { ...input, counts: remaining };
			const [links, gaps] = await Promise.all([
				remaining.criticalThinking > 0 && (compact || job.requestedCount >= 8)
					? planPaths(gapInput, caller)
					: [],
				findGaps(gapInput, topicsCovered, caller)
			]);
			const objectives = await coordinatePlan([...links, ...gaps], input.avoid, caller);
			await ctx.runMutation(internal.questionStudio.production.addGaps, {
				jobId: job._id,
				round: job.production!.round,
				objectives
			});
			return null;
		}
		if (compact) {
			const first = sectionPlan(input);
			const reservation = await retryConflict(() =>
				ctx.runMutation(internal.questionStudio.production.reserveIdeas, {
					jobId: job._id,
					objectives: first
				})
			);
			if (!reservation) return null;
			let objectives = first;
			if (reservation.busy) {
				const busyInput = { ...input, avoid: reservation.avoid };
				const gaps = await findGaps(busyInput, [], caller);
				objectives = [
					...(await coordinatePlan(gaps, reservation.avoid, caller)),
					...sectionPlan(input, undefined, 1)
				];
			}
			await ctx.runMutation(internal.questionStudio.production.installPlan, {
				jobId: job._id,
				objectives,
				supportPages: supportScope(input),
				readingWeights: readingWeights(scoped, input.avoid),
				warnings: []
			});
			return null;
		}
		const [{ pool, warnings }, links, paths] = await Promise.all([
			planContrasts(input, caller),
			counts.criticalThinking >= 3 ? planChains(input, caller) : [],
			planPaths(input, caller)
		]);
		const proposed = [...paths, ...links, ...pool];
		const latest: { busy: boolean; avoid: string[] } | null = await retryConflict(() =>
			ctx.runMutation(internal.questionStudio.production.reserveIdeas, {
				jobId: job._id,
				objectives: proposed
			})
		);
		if (!latest) return null;
		const distinct = await coordinatePlan(proposed, latest.avoid, caller);
		await ctx.runMutation(internal.questionStudio.production.installPlan, {
			jobId: job._id,
			objectives: [...distinct, ...sectionWindows(input, latest.busy)],
			supportPages: supportScope(input),
			warnings
		});
		return null;
	}
});

export const generateCandidateWorker = internalAction({
	args: { ...base, workerIndex: v.number(), companion: v.optional(v.number()) },
	returns: v.null(),
	handler: async (ctx, args): Promise<null> => {
		// Two independent batches can share the same immutable page read. Each
		// claims, reserves budget, settles usage and rechecks the live bank separately.
		let snapshot: ReturnType<typeof load> | undefined;
		const read = () => (snapshot ??= load(ctx, args, args.workerIndex));
		const indexes =
			args.companion === undefined ? [args.workerIndex] : [args.workerIndex, args.companion];
		await Promise.all(indexes.map((i) => runBatch(ctx, args, i, read)));
		return null;
	}
});

async function runBatch(
	ctx: ActionCtx,
	args: { jobId: Id<'questionStudioJobs'>; clerkUserId: string },
	workerIndex: number,
	read: () => ReturnType<typeof load>
) {
	const { jobId } = args;
	const claimed = await retryConflict(() =>
		ctx.runMutation(internal.questionStudio.jobs.claimWorker, { jobId, workerIndex })
	);
	if (!claimed) return null;
	const started = Date.now();
	let candidates: CandidateQuestion[] = [];
	let decisions: { topicId: string; fact: string }[] = [];
	let failed = false;
	let harnessVersion: ReturnType<typeof jobVersion> = HARNESS_VERSION;
	let reasons: string[] = [];
	let failures: { slotId: string; reasons: string[]; previous?: string }[] = [];
	try {
		const data = await read();
		if (!data) return null;
		const { job, pages, context, avoid, focus } = data;
		harnessVersion = jobVersion(job);
		const compact = harnessVersion === HARNESS_VERSION;
		const caller = meteredCaller(ctx, {
			jobId,
			clerkUserId: args.clerkUserId,
			workerIndex,
			harnessVersion,
			deadline: job.createdAt + runDuration(job.requestedCount)
		});
		const batch = job.plan?.workerBatches[workerIndex];
		if (!batch || !job.plan) throw Error('Missing assignment.');
		const allocations = job.plan.topicAllocations.filter((a) => a.taskId === batch.taskId);
		const prior = job.plan.topicAllocations
			.filter((a) => {
				const i = job.plan!.workerBatches.findIndex((b) => b.taskId === a.taskId);
				return i < workerIndex && !job.completedWorkers?.includes(i) && (!compact || !a.section);
			})
			.map((a) => a.notes);
		const reserved = [...prior, ...context.reservedObjectives];
		const result = await draftBatch(
			{
				allocations,
				supportPages: batch.questionType
					? job.production?.supportPages?.[batch.questionType]
					: undefined,
				pages,
				noteFile: context.document.metadata?.originalFileName ?? context.document.title,
				focus,
				avoid,
				reserved,
				sectionAuthor: compact,
				examples: compact
					? undefined
					: (query) =>
							searchExemplars(ctx, { ...query, tiers: exemplarTiers(query.questionType) }).catch(
								() => []
							)
			},
			caller
		);
		decisions = result.accepted.flatMap((item) =>
			item.decision ? [{ topicId: item.slot.topicId, fact: item.decision }] : []
		);
		failures = result.rejected;
		reasons = result.rejected.map((r) => r.reasons.join(' '));
		failed =
			!result.accepted.length &&
			reasons.some((reason) => reason.startsWith('Provider or format failure:'));
		candidates = result.accepted.map(({ slot, draft, keyPassage, priority }) => {
			const citations = draft.evidence.map(({ citationId, quote }) => ({
				...omit(
					slot.evidence.find((c) => c.citationId === citationId)!,
					['text']
				),
				quote,
				anchor: exactExcerpt(quote, keyPassage)
			}));
			return {
				type: 'multiple_choice',
				priority,
				stem: draft.stem,
				options: draft.options,
				correctAnswers: [draft.options[draft.answerIndex]],
				rationale: draft.rationale,
				questionType: slot.questionType,
				topicId: slot.topicId,
				topicTitle: slot.topicTitle,
				objective: slot.objective,
				sourcePageNumbers: [...new Set(citations.map((c) => c.pageNumber))].sort((a, b) => a - b),
				sourceCitations: citations,
				duplicateRisk: 'low',
				similarQuestionIds: [],
				metadata: {
					model:
						[...new Set(result.calls.flatMap((c) => (c.model ? [c.model] : [])))].join('+') ||
						job.model,
					jobId,
					harnessVersion,
					reviewMode: 'independent',
					sourceDocumentId: job.documentId
				}
			};
		});
	} catch (error) {
		failed = true;
		reasons = [error instanceof Error ? error.message : 'Worker failed.'];
	}
	await retryConflict(() =>
		ctx.runMutation(internal.questionStudio.production.commitBatch, {
			jobId,
			workerIndex,
			candidates,
			decisions,
			failures,
			reasons,
			failed
		})
	);
	await captureTelemetry(ctx, {
		event: 'question_generation_worker_completed',
		distinctId: args.clerkUserId,
		properties: {
			job_id: jobId,
			worker_index: workerIndex,
			drafted_count: candidates.length,
			failed,
			latency_ms: Date.now() - started,
			harness_version: harnessVersion
		}
	});
	return null;
}
