import type { Doc } from '../_generated/dataModel';
import { v } from 'convex/values';
import { internalMutation } from '../_generated/server';
import { objectiveValidator, supportPagesValidator } from './validators';
import { candidateValidator, MAX_GENERATED_QUESTIONS } from './shared';
import {
	appendWave,
	coverageText,
	attemptLimit,
	draftTargets,
	MAX_ROUNDS,
	remainingCounts,
	overlap,
	selectWave
} from './coverage';
import { candidateRows, moduleInventory } from './inventory';
import { finishProduction, queueFinalCheck } from './completion';
import { revisit } from './revisit';
import { refillSections } from './refill';
import { closeWorkerState, insertGenerationJobEvent } from './jobRows';
import { expireIfDue } from './deadline';
import { duplicateScorer } from './duplicates';
import { mechanicalCandidateGate } from './candidates';
import { cleanPlainText } from './text';
import { jobVersion, HARNESS_VERSION } from './version';
import { sectionTargets, SECTION_SIZE } from './sectionPlan';

/** A second planner can finish reading while the first is still comparing ideas.
 * Reserve the initial choices atomically and return the live overlap to the planner. */
export const reserveIdeas = internalMutation({
	args: { jobId: v.id('questionStudioJobs'), objectives: v.array(objectiveValidator) },
	returns: v.union(v.null(), v.object({ busy: v.boolean(), avoid: v.array(v.string()) })),
	handler: async (ctx, { jobId, objectives }) => {
		const job = await ctx.db.get(jobId);
		if (
			!job?.production ||
			!job.requestedCounts ||
			job.status !== 'running' ||
			job.dismissedAt ||
			job.production.round ||
			job.plan ||
			(await expireIfDue(ctx, job))
		)
			return null;
		const inventory = await moduleInventory(ctx, jobWithId(job), true);
		const avoid = [
			...inventory.reservedObjectives,
			...inventory.pendingCandidates.map(coverageText),
			...inventory.existingQuestions.map(coverageText),
			...inventory.courseQuestions.map(coverageText)
		];
		const exclude = [
			...inventory.reservedObjectives,
			...[...inventory.existingQuestions, ...inventory.pendingCandidates].flatMap((q) =>
				q.objective ? [q.objective] : []
			)
		];
		const current = jobVersion(job) === HARNESS_VERSION;
		const { selected } = selectWave(
			objectives,
			(current ? sectionTargets : draftTargets)(job.requestedCounts, 0),
			attemptLimit(job.requestedCount),
			exclude,
			inventory.assignedPages
		);
		await ctx.db.patch(jobId, {
			production: { ...job.production, reserve: selected },
			statusText: 'Comparing planned questions with the bank and open drafts.',
			updatedAt: Date.now()
		});
		// Pay for alternate planning only when another writer is reading these pages.
		// Keep its decisions in the comparison even for disjoint readings.
		const reading = new Set(inventory.assignedPages);
		const busy = current
			? objectives.some((o) => o.pages.some((p) => reading.has(p)))
			: inventory.reservedObjectives.length > 0;
		return { busy, avoid };
	}
});

export const installPlan = internalMutation({
	args: {
		jobId: v.id('questionStudioJobs'),
		objectives: v.array(objectiveValidator),
		supportPages: v.optional(supportPagesValidator),
		readingWeights: v.optional(v.array(v.number())),
		warnings: v.array(v.string())
	},
	returns: v.null(),
	handler: async (ctx, { jobId, objectives, warnings, supportPages, readingWeights }) => {
		const job = await ctx.db.get(jobId);
		if (
			!job?.production ||
			job.status !== 'running' ||
			job.dismissedAt ||
			job.production.round ||
			(await expireIfDue(ctx, job))
		)
			return null;
		const inventory = await moduleInventory(ctx, jobWithId(job), true);
		const avoid = [
			...inventory.existingQuestions,
			...inventory.pendingCandidates,
			...inventory.courseQuestions
		].flatMap((q) => (q.objective ? [q.objective] : []));
		const { spare } = selectWave(objectives, job.requestedCounts!, 0, [
			...avoid,
			...inventory.reservedObjectives
		]);
		const planned = spare.filter((o) => !o.section).length;
		const pageCount = new Set(spare.flatMap((o) => o.pages)).size;
		const detail =
			(jobVersion(job) === HARNESS_VERSION
				? spare.length +
					(spare.length === 1 ? ' assignment across ' : ' assignments across ') +
					pageCount +
					(pageCount === 1 ? ' readable page' : ' readable pages')
				: planned + ' distinct objectives available') +
			' after checking ' +
			inventory.moduleCount +
			' module questions, ' +
			(inventory.relatedCount
				? inventory.relatedCount + ' from this source in other modules, '
				: '') +
			(inventory.courseQuestions.length
				? inventory.courseQuestions.length + ' other class questions, '
				: '') +
			inventory.pendingCandidates.length +
			' unsaved drafts and ' +
			inventory.reservedObjectives.length +
			' active assignments.';
		await ctx.db.patch(jobId, {
			production: {
				...job.production,
				supportPages,
				readingWeights,
				reserve: spare,
				reasons: warnings.slice(0, 4)
			},
			statusText: detail,
			updatedAt: Date.now(),
			loop: { enabled: true, pass: 'draft', blueprintSource: 'llm', blueprintCount: planned },
			plan: {
				workerBatches: [],
				topicAllocations: [],
				riskNotes: warnings.slice(0, 4),
				coverageNotes: [detail]
			}
		});
		await insertGenerationJobEvent(ctx, job, { at: Date.now(), label: 'Coverage plan', detail });
		return null;
	}
});

export const addGaps = internalMutation({
	args: {
		jobId: v.id('questionStudioJobs'),
		round: v.number(),
		objectives: v.array(objectiveValidator)
	},
	returns: v.null(),
	handler: async (ctx, { jobId, round, objectives }) => {
		const job = await ctx.db.get(jobId);
		const state = job?.production;
		if (
			!job ||
			!state ||
			state.round !== round ||
			state.rescanned ||
			job.status !== 'running' ||
			job.dismissedAt ||
			!job.requestedCounts ||
			!job.plan ||
			(await expireIfDue(ctx, job))
		)
			return null;
		const remaining = remainingCounts(
			job.requestedCounts,
			(await candidateRows(ctx, jobId)).map((r) => r.candidate)
		);
		const previous = [
			...job.plan.topicAllocations.map((a) => a.notes),
			...state.reserve.map((o) => o.objective)
		];
		const added = objectives.filter((o) => {
			const fresh =
				remaining[o.type] > 0 &&
				o.pages.length > 0 &&
				o.pages.every((n) => state.supportPages?.[o.type].includes(n)) &&
				!previous.some((title) => overlap(title, o.objective));
			if (fresh) previous.push(o.objective);
			return fresh;
		});
		const detail =
			added.length +
			' additional decisions found after comparing the selected text with the questions that passed.';
		await ctx.db.patch(jobId, {
			updatedAt: Date.now(),
			statusText: detail,
			production: { ...state, reserve: [...added, ...state.reserve], rescanned: true },
			plan: { ...job.plan, coverageNotes: [...job.plan.coverageNotes, detail] }
		});
		await insertGenerationJobEvent(ctx, job, { at: Date.now(), label: 'Coverage gaps', detail });
		return null;
	}
});

const jobWithId = (j: Doc<'questionStudioJobs'>) => ({
	jobId: j._id,
	moduleId: j.moduleId,
	documentId: j.documentId
});

export const nextWave = internalMutation({
	args: { jobId: v.id('questionStudioJobs'), finalCheck: v.optional(v.boolean()) },
	returns: v.array(v.number()),
	handler: async (ctx, { jobId, finalCheck }) => {
		const job = await ctx.db.get(jobId);
		if (
			!job?.production ||
			job.status !== 'running' ||
			job.dismissedAt ||
			!job.requestedCounts ||
			(await expireIfDue(ctx, job))
		)
			return [];
		const { production: p } = job;
		const candidates = (await candidateRows(ctx, jobId)).map((r) => r.candidate);
		const remaining = remainingCounts(job.requestedCounts, candidates);
		const limit = attemptLimit(job.requestedCount) - p.attempted;
		const exhausted = p.round >= MAX_ROUNDS || limit <= 0;
		const blocked = p.stopReason;
		if (p.editorial) return [];
		if (candidates.length >= job.requestedCount || exhausted || blocked) {
			await queueFinalCheck(
				ctx,
				job,
				finalCheck,
				candidates.length,
				candidates.length >= job.requestedCount
					? undefined
					: blocked
						? 'The model budget or provider limit stopped this run.'
						: exhausted
							? 'The attempt limit was reached.'
							: undefined
			);
			return [];
		}
		const { existingQuestions, pendingCandidates, reservedObjectives, assignedPages } =
			await moduleInventory(ctx, jobWithId(job));
		const current = [...pendingCandidates, ...candidates];
		const exclude = [
			...reservedObjectives,
			...current.flatMap((q) => (q.objective ? [q.objective] : [])),
			...existingQuestions.flatMap((q) => (q.objective ? [q.objective] : []))
		];
		const pages = [
			...existingQuestions.flatMap((q) => q.sourcePageNumbers ?? []),
			...current
				.filter((q) => q.metadata.sourceDocumentId === job.documentId)
				.flatMap((q) => q.sourcePageNumbers)
		];
		const compact = jobVersion(job) === HARNESS_VERSION;
		const targets = (compact ? sectionTargets : draftTargets)(
			remaining,
			p.round,
			job.plan ? { requested: job.requestedCounts, plan: job.plan } : undefined
		);
		const shortOnPlans = Object.entries(targets).some(
			([type, needed]) => needed > p.reserve.filter((o) => o.type === type).length
		);
		const lateRead =
			job.requestedCount >= 5 && (p.round >= 3 || (p.round >= 1 && p.rescanned && shortOnPlans));
		let late: typeof p.reserve = [];
		if (p.supportPages && job.plan && job.requestedCount >= 5 && p.round > 0) {
			if (compact && p.readingWeights && p.rescanned)
				late = refillSections(
					remaining,
					p.supportPages,
					[...pages, ...assignedPages],
					job.plan,
					p.round,
					p.readingWeights
				);
			else if (lateRead) late = revisit(remaining, p.supportPages, pages, job.plan, p.round);
		}
		const { selected, spare } = selectWave(
			[...late, ...p.reserve],
			targets,
			limit,
			exclude,
			[...pages, ...assignedPages],
			p.round === 1 || late.length > 0
		);
		// Rebuild unused reading windows against the next round's actual coverage.
		const reserve = spare.filter((item) => !late.includes(item));
		if (!selected.length) {
			await queueFinalCheck(ctx, job, finalCheck, candidates.length);
			return [];
		}
		const round = p.round + 1;
		const start = job.plan?.workerBatches.length ?? 0;
		const plan = appendWave(job.plan, selected, round, compact ? SECTION_SIZE : undefined);
		const groups = plan.workerBatches.length - start;
		const missing = Object.values(remaining).reduce((a, b) => a + b, 0);
		const detail = compact
			? round > 1
				? `This round started ${missing} ${missing === 1 ? 'question' : 'questions'} short. Checking new drafts against the source and the rest of the set.`
				: `Reading ${groups} ${groups === 1 ? 'section' : 'sections'} and checking each draft against the source and open runs.`
			: (round > 1 ? 'Filling gaps with ' : 'Writing ') +
				selected.length +
				(selected.length === 1 ? ' assignment. ' : ' assignments. ') +
				reserve.filter((o) => !o.section && !o.rewriteAdvice).length +
				' untried objectives in reserve.';
		await ctx.db.patch(jobId, {
			plan,
			statusText: detail,
			updatedAt: Date.now(),
			production: { ...p, attempted: p.attempted + selected.length, round, reserve }
		});
		await insertGenerationJobEvent(ctx, job, {
			at: Date.now(),
			label: round === 1 ? 'Writing' : 'Refill ' + (round - 1),
			detail
		});
		return plan.workerBatches.slice(start).map((_, i) => start + i);
	}
});

/** The module index and all active runs participate in this same transaction. Two workers
 * racing with each other or a curator save cannot both claim the same question. */
export const commitBatch = internalMutation({
	args: {
		jobId: v.id('questionStudioJobs'),
		workerIndex: v.number(),
		candidates: v.array(candidateValidator),
		decisions: v.optional(v.array(v.object({ topicId: v.string(), fact: v.string() }))),
		reasons: v.array(v.string()),
		failures: v.optional(
			v.array(
				v.object({
					slotId: v.string(),
					reasons: v.array(v.string()),
					previous: v.optional(v.string())
				})
			)
		),
		failed: v.boolean()
	},
	returns: v.null(),
	handler: async (
		ctx,
		{ jobId, workerIndex, candidates, decisions, reasons, failures, failed }
	) => {
		const job = await ctx.db.get(jobId);
		const batch = job?.plan?.workerBatches[workerIndex];
		if (
			!job?.production ||
			!job.requestedCounts ||
			!batch ||
			(!batch.questionType && jobVersion(job) !== HARNESS_VERSION) ||
			job.status !== 'running' ||
			job.dismissedAt ||
			!job.claimedWorkers?.includes(workerIndex) ||
			job.completedWorkers?.includes(workerIndex) ||
			(await expireIfDue(ctx, job))
		)
			return null;
		const source = await ctx.db.get(job.documentId);
		if (!source || source.deletedAt || source.metadata?.indexedAt !== job.sourceIndexedAt) {
			await finishProduction(ctx, job);
			return null;
		}
		const now = Date.now();
		const inventory = await moduleInventory(ctx, jobWithId(job));
		const rows = await candidateRows(ctx, jobId, true);
		const kept = rows.filter((r) => r.index < MAX_GENERATED_QUESTIONS).map((r) => r.candidate);
		const alternatives = rows
			.filter((r) => r.index >= MAX_GENERATED_QUESTIONS)
			.map((r) => r.candidate);
		const extraBefore = alternatives.length;
		const before = kept.length;
		const p = job.production;
		const reportedDuplicates = reasons.filter((r) => /Repeated coverage/i.test(r)).length;
		let blocked = 0;
		const assigned = job.plan!.topicAllocations.filter((a) => a.taskId === batch.taskId);
		const used = new Set<string>();
		const scoreDuplicateRisk = duplicateScorer();
		for (const item of candidates) {
			const assignment = assigned.find((a) => a.topicId === item.topicId);
			const type = assignment?.questionType;
			const allowed = type ? (p.supportPages?.[type] ?? assignment?.sourcePages ?? []) : [];
			if (
				!assignment ||
				used.has(item.topicId) ||
				!type ||
				item.questionType !== type ||
				(batch.questionType !== undefined && type !== batch.questionType) ||
				item.metadata.jobId !== jobId ||
				item.metadata.sourceDocumentId !== job.documentId ||
				item.metadata.harnessVersion !== jobVersion(job) ||
				item.metadata.reviewMode !== 'independent' ||
				(assignment.section
					? !item.objective?.trim() || item.objective.length > 400
					: item.objective !== assignment.notes) ||
				!mechanicalCandidateGate(item).pass ||
				!item.sourceCitations?.some((c) => c.anchor && c.anchor.length >= 6) ||
				!item.sourceCitations.every(
					(c) => c.quote?.trim() && (!c.anchor || c.quote.includes(c.anchor))
				) ||
				!item.sourcePageNumbers.some((n) => assignment.sourcePages.includes(n)) ||
				item.sourcePageNumbers.some(
					(n) =>
						!allowed.includes(n) ||
						(jobVersion(job) === HARNESS_VERSION && !assignment.sourcePages.includes(n)) ||
						(job.sourceMode === 'pages' && !job.selectedPageNumbers?.includes(n))
				)
			) {
				reasons.push('Assignment or evidence check failed.');
				continue;
			}
			used.add(item.topicId);
			const decision = decisions?.find((d) => d.topicId === item.topicId)?.fact;
			if (decision?.trim()) item.objective = cleanPlainText(decision, 350);
			const duplicate = scoreDuplicateRisk(item, inventory.existingQuestions, [
				...kept,
				...alternatives,
				...inventory.pendingCandidates
			]);
			if (duplicate.risk === 'high') {
				blocked++;
				reasons.push('Repeated coverage in this module or another open run.');
				continue;
			}
			if (assignment.section || decision?.trim()) {
				assignment.notes = item.objective!;
				assignment.topicTitle = item.topicTitle;
			}
			const candidate = {
				...item,
				duplicateRisk: duplicate.risk,
				similarQuestionIds: duplicate.similarQuestionIds
			};
			const primary = remainingCounts(job.requestedCounts, kept)[type] > 0;
			const index = primary ? kept.length : MAX_GENERATED_QUESTIONS + alternatives.length;
			await ctx.db.insert('questionStudioJobCandidates', {
				jobId,
				cohortId: job.cohortId,
				index,
				candidate,
				createdAt: now
			});
			await ctx.db.insert('questionStudioJobReviews', {
				jobId,
				cohortId: job.cohortId,
				candidateIndex: index,
				createdAt: now,
				review: {
					candidateIndex: index,
					verdict: 'accept',
					sourceSupport: 'strong',
					answerQuality: 'clear',
					reasons: [
						'Blind answer check and explanation review passed.',
						...(duplicate.risk === 'medium' ? ['Review related coverage before saving.'] : [])
					]
				}
			});
			(primary ? kept : alternatives).push(candidate);
		}
		const accepted = kept.length - before + alternatives.length - extraBefore;
		const withheld = batch.plannedCount - accepted;
		const summaries = reasons.map((r) => cleanPlainText(r, 260));
		const duplicates = reportedDuplicates + blocked;
		const recoverable = assigned.flatMap((a) => {
			if (a.section || a.rewriteAdvice || used.has(a.topicId) || !a.questionType) return [];
			const failure = failures?.find((f) => f.slotId === a.topicId);
			const advice = cleanPlainText(failure?.reasons.join(' ') ?? '', 360);
			if (
				!advice ||
				/repeated coverage|no source evidence|unsupported objective|cost limit|invalid.*key|unauthorized|credit balance/i.test(
					advice
				)
			)
				return [];
			if (
				!/weak alternatives|low teaching value|incomplete (?:rationale|evidence review)|blind solv|teaching explanation|options must|rationale|wording|type|stem|source framing|option letter|provider or format failure/i.test(
					advice
				)
			)
				return [];
			return [
				{
					title: a.topicTitle,
					objective: a.notes,
					type: a.questionType,
					pages: a.sourcePages,
					rewriteAdvice:
						advice +
						(failure?.previous ? ' Rejected example: ' + cleanPlainText(failure.previous, 620) : '')
				}
			];
		});
		const detail = accepted + '/' + batch.plannedCount + ' accepted. ' + summaries.join(' ');
		await ctx.db.patch(jobId, {
			updatedAt: Math.max(now, job.updatedAt + 1),
			plan: job.plan,
			candidateCount: kept.length,
			reviewCount: kept.length,
			completedWorkers: [...(job.completedWorkers ?? []), workerIndex],
			completedWorkerCount: (job.completedWorkerCount ?? 0) + Number(!failed),
			failedWorkerCount: (job.failedWorkerCount ?? 0) + Number(failed),
			workerStates: closeWorkerState(job.workerStates, workerIndex, {
				finishedAt: now,
				failed,
				draftedCount: accepted
			}),
			blockedDuplicateCount: (job.blockedDuplicateCount ?? 0) + duplicates,
			production: {
				...p,
				withheld: p.withheld + withheld,
				reserve: [...p.reserve, ...recoverable],
				reasons: [...new Set([...summaries, ...p.reasons])].slice(0, 12)
			}
		});
		await insertGenerationJobEvent(ctx, job, {
			at: now,
			label: failed ? 'Worker failed' : 'Worker complete',
			detail
		});
		return null;
	}
});
