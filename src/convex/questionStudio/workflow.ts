import { start, WorkflowManager, vWorkflowId, vResultValidator } from '@convex-dev/workflow';
import { getConvexSize, v, type Infer } from 'convex/values';
import { components, internal } from '../_generated/api';
import type { Doc, Id } from '../_generated/dataModel';
import {
	env,
	internalMutation,
	internalQuery,
	type MutationCtx,
	type QueryCtx
} from '../_generated/server';
import { assertJobBinding } from './access';
import { findUserByClerkId } from '../access';
import { validateCounts } from './planning';
import { MAX_QUESTIONS_PER_MODULE } from './shared';
import { scopeValidator } from './validators';
import { questionStudioRateLimiter } from './runtime';
import { MAX_ROUNDS, runDuration } from './coverage';
import { finishProduction } from './completion';
import { cleanPlainText } from './text';
import { questionTypes, runBudget } from './questionTypes';
import { HARNESS_VERSION } from './quality';

const workflow = new WorkflowManager(components.studioWorkflow, {
	workpoolOptions: { maxParallelism: 9, retryActionsByDefault: false }
});
const jobArgs = { jobId: v.id('questionStudioJobs'), clerkUserId: v.string() };
export const generate = workflow
	.define({ args: jobArgs, returns: v.null() })
	.handler(async (step, args): Promise<null> => {
		const api = internal.questionStudio;
		await step.runAction(api.workers.prepare, args, { retry: false });
		for (let i = 0; i <= MAX_ROUNDS; i++) {
			const workers: number[] = await step.runMutation(api.production.nextWave, {
				jobId: args.jobId,
				finalCheck: true
			});
			if (!workers.length) {
				await step.runAction(api.finalReview.check, args, { retry: false });
				return null;
			}
			await Promise.all(
				workers
					.filter((_, i) => i % 2 === 0)
					.map((workerIndex, i) =>
						step.runAction(
							api.workers.generateCandidateWorker,
							{ ...args, workerIndex, companion: workers[i * 2 + 1] },
							{ retry: false }
						)
					)
			);
			await step.runAction(api.reconcile.reviewWave, args, { retry: false });
			if (i === 0 || i === 1)
				await step.runAction(
					api.workers.prepare,
					{ ...args, refresh: true, early: i === 0 },
					{ retry: false }
				);
		}
		return null;
	});

function jobInput(ctx: QueryCtx, jobId: Id<'questionStudioJobs'>) {
	return ctx.db
		.query('questionStudioJobInputs')
		.withIndex('by_jobId', (q) => q.eq('jobId', jobId))
		.unique();
}

export const readInput = internalQuery({
	args: { jobId: jobArgs.jobId },
	returns: v.union(scopeValidator, v.null()),
	handler: async (ctx, { jobId }) => (await jobInput(ctx, jobId))?.scope ?? null
});

export async function beginProduction(
	ctx: MutationCtx,
	job: Doc<'questionStudioJobs'>,
	clerkUserId: string,
	scope: Infer<typeof scopeValidator>
) {
	if (!env.OPENAI_API_KEY) throw Error('OPENAI_API_KEY is not configured for Question Studio.');
	const { topics } = scope;
	if (job.sourceMode !== 'pages' && !topics.length) throw Error('Select at least one topic');
	if (topics.length > 150 || getConvexSize(topics) > 512_000)
		throw Error('Select a smaller set of topics.');
	const module = await ctx.db.get(job.moduleId);
	if (
		!module ||
		module.deletedAt ||
		(module.questionCount ?? 0) + job.requestedCount > MAX_QUESTIONS_PER_MODULE
	)
		throw Error('Choose a module with room for this request. Modules hold up to 150 questions.');
	const source = await ctx.db.get(job.documentId);
	if (
		!source ||
		source.deletedAt ||
		source.metadata?.indexedAt !== job.sourceIndexedAt ||
		!source.metadata?.ragEntryId
	)
		throw Error('Select an indexed source and reload the current pages.');
	await questionStudioRateLimiter.limit(ctx, 'questionStudioGenerationStart', {
		key: clerkUserId,
		throws: true
	});
	await questionStudioRateLimiter.limit(ctx, 'questionStudioGlobalGenerationStart', {
		throws: true
	});
	const jobId = job._id;
	const focus = cleanPlainText(scope.focusNotes ?? '', 1800);
	// Keep large topic maps out of the workflow journal, including repeat planning steps.
	await ctx.db.insert('questionStudioJobInputs', { jobId, scope: { ...scope, focusNotes: focus } });
	const workflowId = await start(
		ctx,
		internal.questionStudio.workflow.generate,
		{ jobId, clerkUserId },
		{
			onComplete: internal.questionStudio.workflow.onComplete,
			context: { jobId },
			startAsync: true
		}
	);
	await ctx.db.patch(jobId, {
		status: 'running',
		pending: true,
		statusText: 'Finding uncovered decisions in your source.',
		updatedAt: Date.now(),
		production: {
			harnessVersion: HARNESS_VERSION,
			workflowId,
			round: 0,
			attempted: 0,
			withheld: 0,
			budgetUsd: runBudget(job.requestedCount),
			reservedUsd: 0,
			reserve: [],
			reasons: [],
			focus,
			selectedTopicIds: job.sourceMode === 'topics' ? topics.map((t) => t.topicId) : undefined
		}
	});
	await ctx.scheduler.runAt(
		job.createdAt + runDuration(job.requestedCount),
		internal.questionStudio.jobs.expireGenerationJob,
		{ jobId }
	);
	await ctx.scheduler.runAfter(0, internal.aiTelemetry.capture, {
		event: 'question_generation_started',
		distinctId: clerkUserId,
		properties: {
			job_id: jobId,
			requested_count: job.requestedCount,
			harness_version: HARNESS_VERSION
		}
	});
}

// Compatibility for clients that created the queued row before starting the action.
export const launch = internalMutation({
	args: {
		...jobArgs,
		moduleId: v.id('module'),
		documentId: v.id('contentLib'),
		scope: scopeValidator,
		counts: v.object({ learn: v.number(), clinical: v.number(), criticalThinking: v.number() })
	},
	returns: v.null(),
	handler: async (ctx, args) => {
		const user = await findUserByClerkId(ctx, args.clerkUserId);
		const job = await ctx.db.get(args.jobId);
		if (
			!user ||
			!job ||
			!['curator', 'dev', 'admin'].includes(user.role ?? '') ||
			(user.role !== 'dev' && user.cohortId !== job.cohortId)
		)
			throw Error('Unauthorized');
		assertJobBinding(job, user._id, { ...args, total: validateCounts(args.counts).total });
		if (
			job.requestedCounts &&
			questionTypes.some((t) => args.counts[t] !== job.requestedCounts![t])
		)
			throw Error('Question mix changed. Start again.');
		if (!job.requestedCounts) await ctx.db.patch(job._id, { requestedCounts: args.counts });
		await beginProduction(ctx, job, args.clerkUserId, args.scope);
		return null;
	}
});

export const onComplete = internalMutation({
	args: {
		workflowId: vWorkflowId,
		result: vResultValidator,
		context: v.object({ jobId: v.id('questionStudioJobs') })
	},
	returns: v.null(),
	handler: async (ctx, { result, context, workflowId }) => {
		const job = await ctx.db.get(context.jobId);
		if (job?.production?.workflowId === workflowId && job.status === 'running') {
			const reason =
				result.kind === 'failed' &&
				/No usable text|No selected topic|Selected pages|Source changed/.test(result.error)
					? 'Check your page selection and choose readable text.'
					: 'The workflow stopped early. Check activity and retry the missing questions.';
			await finishProduction(ctx, job, reason);
		}
		if (job?.production?.workflowId === workflowId) {
			const input = await jobInput(ctx, context.jobId);
			if (input) await ctx.db.delete(input._id);
		}
		await ctx.scheduler.runAfter(0, internal.questionStudio.workflow.cleanHistory, { workflowId });
		return null;
	}
});

export const cleanHistory = internalMutation({
	args: { workflowId: vWorkflowId },
	returns: v.null(),
	handler: async (ctx, { workflowId }) => {
		await workflow.cleanup(ctx, workflowId);
		return null;
	}
});
