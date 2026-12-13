import { readCourseCoverage, courseMatcher, includeCourseMatches } from './courseCoverage';
import { duplicateScorer } from './duplicates';
import { citedSources } from '../../lib/utils/questionSources';
import type { Doc, Id } from '../_generated/dataModel';
import type { QueryCtx } from '../_generated/server';
import {
	MAX_GENERATED_QUESTIONS,
	type CandidateQuestion,
	type ExistingQuestionSummary
} from './shared';

// Alternatives stay outside the review range until the set comparison picks winners.
export const MAX_QUEUE = 3 * MAX_GENERATED_QUESTIONS;
export const MAX_OPEN_PER_MODULE = 8;
export const MAX_OPEN_PER_CREATOR = 16;

export function launchWarning(creatorRuns: number, moduleRuns: number) {
	if (moduleRuns >= MAX_OPEN_PER_MODULE)
		return `This module has ${MAX_OPEN_PER_MODULE} open runs. Finish or close a run here, or choose another module.`;
	if (creatorRuns >= MAX_OPEN_PER_CREATOR)
		return `You have ${MAX_OPEN_PER_CREATOR} open runs. Finish or close a run before starting another.`;
}

type Reader = Pick<QueryCtx, 'db'>;
type Job = Doc<'questionStudioJobs'>;

// Before v37, starting a run dismissed the previous one. Keep the last unsaved set
// visible (and in the duplicate check) without scanning the creator's history.
function openJobs([active, legacy]: Job[][]) {
	return [
		...active,
		...legacy.filter((j) => (j.candidateCount ?? 0) > (j.savedCandidateIndexes?.length ?? 0))
	].sort((a, b) => b.createdAt - a.createdAt || b._creationTime - a._creationTime);
}

export async function openCreatorJobs(ctx: Reader, user: Doc<'users'>) {
	const rows = await Promise.all(
		[true, undefined].map((pending) =>
			ctx.db
				.query('questionStudioJobs')
				.withIndex('by_open_creator', (q) => {
					const index = q
						.eq('createdByUserId', user._id)
						.eq('pending', pending)
						.eq('dismissedAt', undefined);
					return pending ? index : index.eq('status', 'ready');
				})
				.take(MAX_OPEN_PER_CREATOR + 1)
		)
	);
	return openJobs(rows).filter((j) => user.role === 'dev' || user.cohortId === j.cohortId);
}

export async function openModuleJobs(ctx: Reader, moduleId: Id<'module'>) {
	return openJobs(
		await Promise.all(
			[true, undefined].map((pending) =>
				ctx.db
					.query('questionStudioJobs')
					.withIndex('by_open_module', (q) => {
						const index = q
							.eq('moduleId', moduleId)
							.eq('pending', pending)
							.eq('dismissedAt', undefined);
						return pending ? index : index.eq('status', 'ready');
					})
					.take(MAX_OPEN_PER_MODULE + 1)
			)
		)
	);
}

export function summarizeQuestion(
	q: Doc<'question'>,
	documentId: Id<'contentLib'>
): ExistingQuestionSummary {
	const cited = citedSources(q.metadata).find((s) => s.sourceDocumentId === documentId);
	const generation = q.metadata.generation;
	return {
		_id: q._id,
		stem: q.stem,
		options: q.options.map((o) => o.id + ':' + o.text),
		correctAnswers: q.correctAnswers,
		rationale: q.rationale ?? q.explanation,
		status: q.status,
		sourceDocumentId: cited?.sourceDocumentId,
		sourcePageNumbers: cited?.sourcePageNumbers,
		objective: generation?.objective,
		topicTitle: generation?.topicTitle,
		questionType: generation?.questionType,
		reasoningOrder: generation?.reasoningOrder
	};
}

/** A course may split a single deck over several modules. Check recent work in
 * those siblings without scanning unrelated modules or crossing classes. */
async function relatedWork(
	ctx: Reader,
	args: { moduleId: Id<'module'>; documentId: Id<'contentLib'> }
) {
	const target = await ctx.db.get(args.moduleId);
	if (!target || target.deletedAt) throw Error('Module not found');
	const [generated, links, active, courseRuns] = await Promise.all([
		ctx.db
			.query('question')
			.withIndex('by_generation_document', (q) =>
				q.eq('metadata.generation.sourceDocumentId', args.documentId).eq('deletedAt', undefined)
			)
			.order('desc')
			.take(161),
		ctx.db
			.query('questionDocumentLinks')
			.withIndex('by_document', (q) => q.eq('documentId', args.documentId))
			.order('desc')
			.take(161),
		ctx.db
			.query('questionStudioJobs')
			.withIndex('by_open_document', (q) =>
				q.eq('documentId', args.documentId).eq('pending', true).eq('dismissedAt', undefined)
			)
			.order('desc')
			.take(13),
		ctx.db
			.query('questionStudioJobs')
			.withIndex('by_open_class', (q) =>
				q.eq('classId', target.classId).eq('pending', true).eq('dismissedAt', undefined)
			)
			.order('desc')
			.take(13)
	]);
	const open = [...new Map([...active, ...courseRuns].map((row) => [row._id, row])).values()];
	const manual = await Promise.all(links.slice(0, 160).map((link) => ctx.db.get(link.questionId)));
	const saved = [
		...new Map(
			[...generated.slice(0, 160), ...manual].flatMap((q) =>
				q && !q.deletedAt && q.status !== 'archived' && q.moduleId !== args.moduleId
					? [[q._id, q] as const]
					: []
			)
		).values()
	];
	const ids = [...new Set([...saved, ...open].map((r) => r.moduleId))].filter(
		(id) => id !== args.moduleId
	);
	const siblings = new Set(
		(await Promise.all(ids.map((id) => ctx.db.get(id)))).flatMap((m) =>
			m &&
			!m.deletedAt &&
			m.status !== 'archived' &&
			m.classId === target.classId &&
			(!m.cohortId || !target.cohortId || m.cohortId === target.cohortId)
				? [m._id]
				: []
		)
	);
	const jobs = open.filter(
		(j) => siblings.has(j.moduleId) && (!target.cohortId || j.cohortId === target.cohortId)
	);
	const summaries = saved
		.filter((q) => siblings.has(q.moduleId))
		.map((q) => summarizeQuestion(q, args.documentId))
		.filter((q) => q.sourceDocumentId === args.documentId);
	return {
		summaries,
		jobs: jobs.slice(0, 4),
		limited:
			jobs.length > 4 ||
			active.length > 12 ||
			courseRuns.length > 12 ||
			generated.length > 160 ||
			links.length > 160
	};
}

export async function moduleInventory(
	ctx: Pick<QueryCtx, 'db'>,
	args: { moduleId: Id<'module'>; documentId: Id<'contentLib'>; jobId?: Id<'questionStudioJobs'> },
	includeCourse = false
) {
	const questions = await ctx.db
		.query('question')
		.withIndex('by_moduleId_order', (q) => q.eq('moduleId', args.moduleId))
		.take(501);
	if (questions.length > 500)
		throw Error(
			'This module is too large for a complete duplicate check. Choose a smaller module.'
		);
	const related = await relatedWork(ctx, args);
	const moduleQuestions = questions
		.filter((q) => !q.deletedAt && q.status !== 'archived')
		.map((q) => summarizeQuestion(q, args.documentId));
	const existingQuestions = [...moduleQuestions, ...related.summaries];
	const course = includeCourse
		? await readCourseCoverage(ctx, args.moduleId, existingQuestions)
		: { items: [], limited: false };
	const jobs = await openModuleJobs(ctx, args.moduleId);
	if (jobs.length > MAX_OPEN_PER_MODULE)
		throw Error('Too many open runs. Close a run before trying again.');
	const others = [...jobs, ...related.jobs].filter(
		(j) => j._id !== args.jobId && !j.dismissedAt && j.status !== 'failed'
	);
	const assignments = others.flatMap((j) =>
		j.status === 'running'
			? j.production?.round === 0
				? j.production.reserve
						.filter((o) => !o.section || !!j.production?.harnessVersion)
						.map((o) => ({
							notes: o.objective,
							pages: j.documentId === args.documentId ? o.pages : []
						}))
				: (j.plan?.topicAllocations ?? [])
						.filter((a) => {
							const index = j.plan?.workerBatches.findIndex((b) => b.taskId === a.taskId);
							return index !== undefined && !j.completedWorkers?.includes(index);
						})
						.map((a) => ({
							notes: a.notes,
							pages: j.documentId === args.documentId ? a.sourcePages : []
						}))
			: []
	);
	const pendingCandidates = (
		await Promise.all(
			others.map(async (j) => {
				const rows = await candidateRows(ctx, j._id, true);
				return rows
					.filter(
						(r) =>
							!j.savedCandidateIndexes?.includes(r.index) &&
							!j.skippedCandidateIndexes?.includes(r.index)
					)
					.map((r) => r.candidate);
			})
		)
	).flat();
	return {
		existingQuestions,
		pendingCandidates,
		reservedObjectives: assignments.map((a) => a.notes),
		assignedPages: assignments.flatMap((a) => a.pages),
		openCount: jobs.length,
		moduleCount: moduleQuestions.length,
		relatedCount: related.summaries.length,
		courseQuestions: course.items,
		relatedLimited: related.limited || course.limited,
		nextOrder: (questions.at(-1)?.order ?? -1) + 1,
		questions
	};
}

export function candidateRows(
	ctx: Pick<QueryCtx, 'db'>,
	jobId: Id<'questionStudioJobs'>,
	alternates = false
) {
	return ctx.db
		.query('questionStudioJobCandidates')
		.withIndex('by_jobId_index', (q) =>
			q.eq('jobId', jobId).lt('index', alternates ? MAX_QUEUE : MAX_GENERATED_QUESTIONS)
		)
		.take(alternates ? MAX_QUEUE : MAX_GENERATED_QUESTIONS);
}

/** Recompute risks against other work, both while the publication dialog is open
 * and in the final write transaction. Compare picks in stable order even if the
 * curator selected them out of order or edited a draft after generation. */
export function selectionRisks(
	inventory: Awaited<ReturnType<typeof moduleInventory>>,
	picks: { index: number; candidate: CandidateQuestion }[]
) {
	const compare = duplicateScorer();
	const match = courseMatcher(inventory.courseQuestions);
	const high: number[] = [],
		medium: number[] = [];
	const pending = [...inventory.pendingCandidates];
	for (const { index, candidate } of picks.toSorted((a, b) => a.index - b.index)) {
		const { risk } = includeCourseMatches(
			compare(candidate, inventory.existingQuestions, pending),
			match(candidate)
		);
		if (risk === 'high') high.push(index);
		else if (risk === 'medium') medium.push(index);
		if (risk !== 'high') pending.push(candidate);
	}
	return { high, medium, limited: inventory.relatedLimited };
}
