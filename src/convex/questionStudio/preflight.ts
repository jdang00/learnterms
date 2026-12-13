import { courseMatcher } from './courseCoverage';
import { v } from 'convex/values';
import { authCuratorQuery } from '../authQueries';
import { requireClassAccess } from '../access';
import { duplicateScorer, stemSimilarity, answerText } from './duplicates';
import { cleanPlainText } from './text';
import type { ExistingQuestionSummary, CandidateQuestion } from './shared';
import {
	candidateRows,
	moduleInventory,
	selectionRisks,
	launchWarning,
	openCreatorJobs
} from './inventory';
import { MAX_QUESTIONS_PER_MODULE, MAX_GENERATED_QUESTIONS } from './shared';

export const getCoverage = authCuratorQuery({
	args: { moduleId: v.id('module'), documentId: v.id('contentLib') },
	returns: v.object({
		moduleCount: v.number(),
		relatedCount: v.number(),
		courseCount: v.number(),
		relatedLimited: v.boolean(),
		room: v.number(),
		launchWarning: v.optional(v.string()),
		pending: v.number(),
		assigned: v.number(),
		pages: v.array(
			v.object({ page: v.number(), saved: v.number(), pending: v.number(), active: v.boolean() })
		)
	}),
	handler: async (ctx, args) => {
		const module = await ctx.db.get(args.moduleId);
		if (!module || module.deletedAt) throw Error('Module not found');
		const course = await requireClassAccess(ctx, ctx.user, module.classId);
		const document = await ctx.db.get(args.documentId);
		if (!document || document.deletedAt || document.cohortId !== course.cohortId)
			throw Error('Choose a document from this cohort.');
		const [inventory, open] = await Promise.all([
			moduleInventory(ctx, args, true),
			openCreatorJobs(ctx, ctx.user)
		]);
		const {
			moduleCount,
			relatedCount,
			relatedLimited,
			courseQuestions,
			existingQuestions,
			pendingCandidates,
			reservedObjectives,
			assignedPages
		} = inventory;
		const pages = new Map<
			number,
			{ page: number; saved: number; pending: number; active: boolean }
		>();
		function counts(page: number) {
			const row = pages.get(page) ?? { page, saved: 0, pending: 0, active: false };
			pages.set(page, row);
			return row;
		}
		for (const q of existingQuestions)
			for (const n of new Set(q.sourcePageNumbers)) counts(n).saved++;
		for (const q of pendingCandidates)
			if (q.metadata.sourceDocumentId === args.documentId)
				for (const n of new Set(q.sourcePageNumbers)) counts(n).pending++;
		for (const n of assignedPages) counts(n).active = true;
		return {
			moduleCount,
			relatedCount,
			relatedLimited,
			courseCount: courseQuestions.length,
			launchWarning: launchWarning(open.length, inventory.openCount),
			room: Math.max(0, MAX_QUESTIONS_PER_MODULE - (module.questionCount ?? moduleCount)),
			pending: pendingCandidates.length,
			assigned: reservedObjectives.length,
			pages: [...pages.values()].sort((a, b) => a.page - b.page)
		};
	}
});

/** On demand only. Use the same live pool and risk thresholds as saving. */
export const compareCandidate = authCuratorQuery({
	args: { jobId: v.id('questionStudioJobs'), candidateIndex: v.number() },
	returns: v.array(
		v.object({
			origin: v.string(),
			stem: v.string(),
			answer: v.string(),
			pages: v.array(v.number()),
			risk: v.string()
		})
	),
	handler: async (ctx, { jobId, candidateIndex }) => {
		const job = await ctx.db.get(jobId);
		if (
			!job ||
			job.dismissedAt ||
			job.status !== 'ready' ||
			(ctx.user.role !== 'dev' && ctx.user.cohortId !== job.cohortId)
		)
			throw Error('Run unavailable');
		const module = await ctx.db.get(job.moduleId);
		if (!module || module.deletedAt) throw Error('Module not found');
		await requireClassAccess(ctx, ctx.user, module.classId);
		const rows = await candidateRows(ctx, jobId);
		const candidate = rows.find((r) => r.index === candidateIndex)?.candidate;
		if (!candidate || !Number.isSafeInteger(candidateIndex)) throw Error('Question not found');
		const { existingQuestions, courseQuestions, pendingCandidates } = await moduleInventory(
			ctx,
			{
				jobId,
				moduleId: job.moduleId,
				documentId: job.documentId
			},
			true
		);
		const scoreDuplicateRisk = duplicateScorer();
		function measure(q: ExistingQuestionSummary | CandidateQuestion, origin: string) {
			const saved = '_id' in q;
			const { risk } = saved
				? scoreDuplicateRisk(candidate!, [q])
				: scoreDuplicateRisk(candidate!, [], [q]);
			const sameSource = saved
				? q.sourceDocumentId === job!.documentId
				: q.metadata.sourceDocumentId === job!.documentId;
			const pages = sameSource ? (q.sourcePageNumbers ?? []) : [];
			const score = Math.max(
				stemSimilarity(q.stem, candidate!.stem),
				q.objective && candidate!.objective ? stemSimilarity(q.objective, candidate!.objective) : 0
			);
			return {
				origin,
				risk,
				score,
				stem: cleanPlainText(q.stem, 700),
				pages: pages.slice(0, 8),
				answer: cleanPlainText(saved ? answerText(q) : q.correctAnswers.join(' / '), 260)
			};
		}
		const rank: Record<string, number> = { high: 2, medium: 1, low: 0 };
		return [
			...existingQuestions.map((q) =>
				measure(q, q.status === 'published' ? 'Published' : 'Saved draft')
			),
			...courseMatcher(courseQuestions)(candidate).map(({ question, risk, score }) => ({
				origin:
					question.courseModule +
					' · ' +
					(question.status === 'published' ? 'Published' : 'Saved draft'),
				risk,
				score,
				stem: question.stem,
				pages: [],
				answer: answerText(question)
			})),
			...pendingCandidates.map((q) => measure(q, 'Other open run')),
			...rows
				.filter(
					(r) =>
						r.index !== candidateIndex &&
						!job.savedCandidateIndexes?.includes(r.index) &&
						!job.skippedCandidateIndexes?.includes(r.index)
				)
				.map((r) => measure(r.candidate, 'This run · Q' + (r.index + 1)))
		]
			.filter((q) => q.risk !== 'low' || q.score >= 0.28)
			.sort((a, b) => rank[b.risk] - rank[a.risk] || b.score - a.score)
			.slice(0, 4)
			.map(({ score: _score, ...q }) => q);
	}
});

export const checkSelection = authCuratorQuery({
	args: { jobId: v.id('questionStudioJobs'), candidateIndexes: v.array(v.number()) },
	returns: v.object({
		high: v.array(v.number()),
		medium: v.array(v.number()),
		limited: v.boolean()
	}),
	handler: async (ctx, { jobId, candidateIndexes }) => {
		const job = await ctx.db.get(jobId);
		if (
			!job ||
			job.dismissedAt ||
			job.status !== 'ready' ||
			job.createdByUserId !== ctx.user._id ||
			(ctx.user.role !== 'dev' && job.cohortId !== ctx.user.cohortId)
		)
			throw Error('Run unavailable');
		const module = await ctx.db.get(job.moduleId);
		if (!module || module.deletedAt) throw Error('Module not found');
		const course = await requireClassAccess(ctx, ctx.user, module.classId);
		const source = await ctx.db.get(job.documentId);
		if (
			!source ||
			source.deletedAt ||
			source.cohortId !== course.cohortId ||
			source.metadata?.indexedAt !== job.sourceIndexedAt
		)
			throw Error('Source changed');
		if (!candidateIndexes.length || candidateIndexes.length > MAX_GENERATED_QUESTIONS)
			throw Error('Selection unavailable');
		const wanted = new Set(candidateIndexes);
		const picks = (await candidateRows(ctx, jobId)).filter(
			({ index }) =>
				wanted.has(index) &&
				!job.skippedCandidateIndexes?.includes(index) &&
				!job.savedCandidateIndexes?.includes(index)
		);
		if (!picks.length || picks.length !== candidateIndexes.length)
			throw Error('Selection unavailable');
		return selectionRisks(
			await moduleInventory(
				ctx,
				{ jobId, moduleId: job.moduleId, documentId: job.documentId },
				true
			),
			picks
		);
	}
});
