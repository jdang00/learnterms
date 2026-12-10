import { v } from 'convex/values';
import { internal } from '../_generated/api';
import type { Doc, Id } from '../_generated/dataModel';
import { internalMutation, internalQuery } from '../_generated/server';
import { assertCohortStaff, requireClassAccess } from '../access';
import { authCuratorMutation, authCuratorQuery } from '../authQueries';
import { questionStudioRateLimiter } from '../questionStudio/runtime';
import { getRationalePlainText } from '../../lib/utils/rationale';
import { MAX_SOURCE_DOCUMENTS, citedSources } from '../../lib/utils/questionSources';
import { topicOverlap, topicWords } from './checks';
import { assistInput, assistResultValidator, assistStepValidator } from './validators';

const MAX_TEXT = 6000;
const MAX_OPTION = 300;
const MAX_DISTRACTORS = 20;

/** Starts a run; the editor watches it with `getQuestionAssistRun`. */
export const startQuestionAssist = authCuratorMutation({
	args: { moduleId: v.id('module'), ...assistInput },
	returns: v.id('questionAssistRuns'),
	handler: async (ctx, { moduleId, ...input }) => {
		const module = await ctx.db.get(moduleId);
		if (!module || module.deletedAt) throw new Error('Module not found');
		const classDoc = await requireClassAccess(ctx, ctx.user, module.classId);
		assertCohortStaff(ctx.user, classDoc.cohortId);

		const stem = input.stem.trim();
		const correct = input.correct.map((text) => text.trim()).filter(Boolean);
		if (!stem) throw new Error('Write the question stem first.');
		if (correct.length === 0) throw new Error('Mark the correct answer first.');
		if (stem.length > MAX_TEXT || input.rationale.length > MAX_TEXT)
			throw new Error('The question is too long for AI assist.');
		if ([...correct, ...input.wrong].some((option) => option.length > MAX_OPTION))
			throw new Error('An option is too long for AI assist.');
		const distractorCount =
			input.questionType === 'multiple_choice'
				? Math.max(0, Math.min(MAX_DISTRACTORS, Math.floor(input.distractorCount)))
				: 0;
		const cited = [
			...new Set([
				...(input.sourceDocumentIds ?? []),
				...(input.sourceDocumentId ? [input.sourceDocumentId] : [])
			])
		].slice(0, MAX_SOURCE_DOCUMENTS);
		for (const id of cited) {
			const document = await ctx.db.get(id);
			if (!document || document.deletedAt || document.cohortId !== classDoc.cohortId)
				throw new Error('Source document not found');
		}

		await questionStudioRateLimiter.limit(ctx, 'questionAssistStart', {
			key: ctx.user._id,
			throws: true
		});
		const runId = await ctx.db.insert('questionAssistRuns', {
			userId: ctx.user._id,
			moduleId,
			status: 'running',
			input: {
				...input,
				sourceDocumentId: undefined,
				sourceDocumentIds: cited.length ? cited : undefined,
				stem,
				correct,
				wrong: input.wrong.map((text) => text.trim()).filter(Boolean),
				distractorCount
			},
			steps: [],
			startedAt: Date.now()
		});
		await ctx.scheduler.runAfter(0, internal.questionAssist.agent.runQuestionAssist, { runId });
		return runId;
	}
});

export const getQuestionAssistRun = authCuratorQuery({
	args: { runId: v.id('questionAssistRuns') },
	handler: async (ctx, { runId }) => {
		const run = await ctx.db.get(runId);
		if (!run || run.userId !== ctx.user._id) return null;
		return {
			_id: run._id,
			status: run.status,
			steps: run.steps,
			result: run.result,
			error: run.error,
			startedAt: run.startedAt,
			finishedAt: run.finishedAt,
			model: run.model,
			costUsd: run.costUsd,
			hadRationale: run.input.rationale.trim().length > 0
		};
	}
});

export const recordStep = internalMutation({
	args: { runId: v.id('questionAssistRuns'), step: assistStepValidator },
	returns: v.null(),
	handler: async (ctx, { runId, step }) => {
		const run = await ctx.db.get(runId);
		if (!run || run.status !== 'running') return null;
		const index = run.steps.findIndex((existing) => existing.id === step.id);
		const steps =
			index === -1 ? [...run.steps, step] : run.steps.map((s, i) => (i === index ? step : s));
		// Searches and reads that happen mid-draft still read before the writing step.
		const rank = { search: 0, read: 0, write: 1, check: 2 } as const;
		await ctx.db.patch(runId, { steps: steps.sort((a, b) => rank[a.kind] - rank[b.kind]) });
		return null;
	}
});

export const finishRun = internalMutation({
	args: {
		runId: v.id('questionAssistRuns'),
		result: v.optional(assistResultValidator),
		error: v.optional(v.string()),
		model: v.string(),
		costUsd: v.number()
	},
	returns: v.null(),
	handler: async (ctx, { runId, result, error, model, costUsd }) => {
		const run = await ctx.db.get(runId);
		if (!run || run.status !== 'running') return null;
		await ctx.db.patch(runId, {
			status: result ? 'done' : 'failed',
			result,
			error: result ? undefined : (error ?? 'AI assist failed.'),
			// A step still running when the run ends finished with it.
			steps: run.steps.map((step) =>
				step.status === 'active' ? { ...step, status: result ? 'done' : 'error' } : step
			),
			model,
			costUsd,
			finishedAt: Date.now()
		});
		return null;
	}
});

type CandidateDocument = {
	id: Id<'contentLib'>;
	title: string;
	pageCount?: number;
	/** Higher searches first. */
	score: number;
};

const citedDocuments = (question: Doc<'question'>) =>
	citedSources(question.metadata).map((source) => source.sourceDocumentId);

const isSearchable = (doc: Doc<'contentLib'>) =>
	!doc.deletedAt &&
	doc.metadata?.storageProvider === 'r2' &&
	Boolean(doc.metadata?.ragEntryId) &&
	(doc.metadata?.ingestionStatus === 'indexed' || doc.metadata?.ingestionStatus === 'mapped');

/** Everything the agent needs besides the question: where to search, and how this module writes. */
export const getRunContext = internalQuery({
	args: { runId: v.id('questionAssistRuns') },
	handler: async (ctx, { runId }) => {
		const run = await ctx.db.get(runId);
		if (!run) return null;
		const module = await ctx.db.get(run.moduleId);
		const classDoc = module ? await ctx.db.get(module.classId) : null;
		if (!module || !classDoc) return null;
		const user = await ctx.db.get(run.userId);

		const moduleQuestions = (
			await ctx.db
				.query('question')
				.withIndex('by_moduleId', (q) => q.eq('moduleId', module._id))
				.take(250)
		).filter((question) => !question.deletedAt);

		// Documents this class already cites are where its material lives.
		const cites = new Map<string, number>();
		const cite = (id: Id<'contentLib'> | undefined, weight: number) => {
			if (id) cites.set(id, (cites.get(id) ?? 0) + weight);
		};
		for (const question of moduleQuestions) for (const id of citedDocuments(question)) cite(id, 3);
		const siblings = await ctx.db
			.query('module')
			.withIndex('by_classId', (q) => q.eq('classId', classDoc._id))
			.take(40);
		for (const sibling of siblings) {
			if (sibling._id === module._id || sibling.deletedAt) continue;
			const questions = await ctx.db
				.query('question')
				.withIndex('by_moduleId', (q) => q.eq('moduleId', sibling._id))
				.take(25);
			for (const question of questions)
				if (!question.deletedAt) for (const id of citedDocuments(question)) cite(id, 1);
		}

		// The curator's own citations search first, in their order.
		const curatorCited = [
			...(run.input.sourceDocumentIds ?? []),
			...(run.input.sourceDocumentId ? [run.input.sourceDocumentId] : [])
		];
		const stemWords = topicWords(run.input.stem);
		const titleWords = topicWords(`${module.title} ${classDoc.name}`);
		const documents: CandidateDocument[] = (
			await ctx.db
				.query('contentLib')
				.withIndex('by_cohortId', (q) => q.eq('cohortId', classDoc.cohortId))
				.order('desc')
				.take(300)
		)
			.filter(isSearchable)
			.map((doc) => {
				const words = topicWords(doc.title);
				return {
					id: doc._id,
					title: doc.title,
					pageCount: doc.metadata?.pageCount,
					score:
						(curatorCited.includes(doc._id) ? 1000 - curatorCited.indexOf(doc._id) : 0) +
						(cites.get(doc._id) ?? 0) +
						6 * topicOverlap(words, stemWords) +
						4 * topicOverlap(words, titleWords)
				};
			})
			.sort((a, b) => b.score - a.score)
			.slice(0, 40);

		// The module's own questions that read most like this one show its voice and option style.
		// Same-type questions come first; multiple choice fills in when there are none.
		const examples = moduleQuestions
			.filter(
				(question) =>
					(question.type === run.input.questionType || question.type === 'multiple_choice') &&
					question.status === 'published' &&
					getRationalePlainText(question.rationale ?? question.explanation).length > 40
			)
			.map((question) => ({
				question,
				rank:
					(question.type === run.input.questionType ? 1 : 0) +
					topicOverlap(stemWords, topicWords(question.stem))
			}))
			.sort((a, b) => b.rank - a.rank)
			.slice(0, 3)
			.map(({ question }) => ({
				stem: getRationalePlainText(question.stem),
				// Other types store encoded options; their stem and rationale carry the voice.
				options:
					question.type === 'multiple_choice'
						? question.options.map((option) => ({
								text: option.text,
								correct: question.correctAnswers.includes(option.id)
							}))
						: [],
				rationale: getRationalePlainText(question.rationale ?? question.explanation).slice(0, 900)
			}));

		return {
			input: run.input,
			userId: run.userId,
			clerkUserId: user?.clerkUserId,
			moduleTitle: module.title,
			className: classDoc.name,
			hasCitations: cites.size > 0,
			documents,
			examples
		};
	}
});
