import { courseMatcher, includeCourseMatches } from './courseCoverage';
import { syncDecision } from '../questions/decisionIndex';
import { authCuratorMutation } from '../authQueries';
import { reviewFlags } from './checks';
import { candidateRows, moduleInventory, selectionRisks } from './inventory';
import { ConvexError, v } from 'convex/values';
import { internal } from '../_generated/api';
import type { Id } from '../_generated/dataModel';
import { mutation } from '../_generated/server';
import { applyQuestionCreationDeltaAndEvaluateBadges } from '../badgeEngine';
import { adjustModuleQuestionCount } from '../moduleStats';
import { assertSaveAccess, getActor } from './authorization';
import { candidateToQuestionInsert, mechanicalCandidateGate } from './candidates';
import { duplicateScorer, scoreDuplicateRisk } from './duplicates';
import { hydrateGenerationJob } from './jobRows';
import { answerPosition, assertStandaloneRationale } from './presentation';
import { HARNESS_VERSION } from './quality';

import { MAX_GENERATED_QUESTIONS, MAX_QUESTIONS_PER_MODULE, candidateValidator } from './shared';

/** Curators edit content only; source provenance and the original AI draft stay server-owned. */
export const editCandidate = mutation({
	args: {
		jobId: v.id('questionStudioJobs'),
		candidateIndex: v.number(),
		expectedRevision: v.number(),
		stem: v.string(),
		options: v.array(v.string()),
		answerIndex: v.number(),
		rationale: v.string()
	},
	returns: candidateValidator,
	handler: async (ctx, args) => {
		const { user, identity } = await getActor(ctx);
		const job = await ctx.db.get(args.jobId);
		if (!job || job.createdByUserId !== user._id || job.status !== 'ready' || job.dismissedAt)
			throw new Error('Run is not available for editing');
		await assertSaveAccess(ctx, { moduleId: job.moduleId, documentId: job.documentId });
		const source = await ctx.db.get(job.documentId);
		if (job.sourceIndexedAt !== source?.metadata?.indexedAt)
			throw new ConvexError('Source was reindexed; regenerate before editing');
		if (
			!Number.isInteger(args.candidateIndex) ||
			job.savedCandidateIndexes?.includes(args.candidateIndex) ||
			job.skippedCandidateIndexes?.includes(args.candidateIndex)
		)
			throw new Error('This candidate is already saved or unavailable');
		const rows = await ctx.db
			.query('questionStudioJobCandidates')
			.withIndex('by_jobId_index', (q) => q.eq('jobId', args.jobId))
			.take(MAX_GENERATED_QUESTIONS);
		const row = rows[args.candidateIndex];
		if (!row) throw new Error('Candidate not found');
		if ((row.candidate.metadata.curatorRevision ?? 0) !== args.expectedRevision)
			throw new Error(
				'This draft changed in another window. Cancel and reopen the editor to use the latest version.'
			);
		const stem = args.stem.trim(),
			rationale = args.rationale.trim(),
			options = args.options.map((option) => option.trim());
		if (
			!stem ||
			stem.length > 900 ||
			!rationale ||
			rationale.length > 1600 ||
			options.length !== 4 ||
			options.some((option) => !option || option.length > 260) ||
			new Set(options.map((option) => option.normalize('NFKC').toLowerCase())).size !== 4 ||
			!Number.isInteger(args.answerIndex) ||
			args.answerIndex < 0 ||
			args.answerIndex > 3
		)
			throw new Error(
				'Enter a question, rationale, four distinct options, and one correct answer within the field limits.'
			);
		assertStandaloneRationale(rationale);
		const now = Date.now();
		const candidate = {
			...row.candidate,
			objective:
				stem !== row.candidate.stem || options[args.answerIndex] !== row.candidate.correctAnswers[0]
					? undefined
					: row.candidate.objective,
			stem,
			rationale,
			options,
			correctAnswers: [options[args.answerIndex]],
			metadata: {
				...row.candidate.metadata,
				curatorEditedAt: now,
				curatorRevision: args.expectedRevision + 1
			}
		};
		if (!mechanicalCandidateGate(candidate).pass)
			throw Error('Check the answer, wording and cited pages.');
		const inventory = await moduleInventory(
			ctx,
			{
				jobId: job._id,
				moduleId: job.moduleId,
				documentId: job.documentId
			},
			true
		);
		const duplicate = includeCourseMatches(
			scoreDuplicateRisk(candidate, inventory.existingQuestions, [
				...inventory.pendingCandidates,
				...rows
					.filter(
						(r) =>
							r._id !== row._id &&
							!job.savedCandidateIndexes?.includes(r.index) &&
							!job.skippedCandidateIndexes?.includes(r.index)
					)
					.map((r) => r.candidate)
			]),
			courseMatcher(inventory.courseQuestions)(candidate)
		);
		if (duplicate.risk === 'high')
			throw Error('This edit would repeat a question in this class or an open run.');
		candidate.duplicateRisk = duplicate.risk;
		candidate.similarQuestionIds = duplicate.similarQuestionIds;
		await ctx.db.patch(row._id, {
			candidate,
			originalCandidate: row.originalCandidate ?? row.candidate
		});
		await ctx.db.patch(job._id, { updatedAt: Math.max(now, job.updatedAt + 1) });
		await ctx.scheduler.runAfter(0, internal.aiTelemetry.capture, {
			event: 'question_generation_edited',
			distinctId: identity.subject,
			properties: {
				job_id: job._id,
				candidate_index: args.candidateIndex,
				edit_stage: 'candidate_review',
				revision: candidate.metadata.curatorRevision,
				harness_version: candidate.metadata.harnessVersion
			}
		});
		return candidate;
	}
});

export const saveSelectedCandidates = mutation({
	args: {
		moduleId: v.id('module'),
		documentId: v.id('contentLib'),
		jobId: v.id('questionStudioJobs'),
		candidateIndexes: v.array(v.number()),
		status: v.optional(v.union(v.literal('draft'), v.literal('published'))),
		confirmEditedEvidence: v.optional(v.boolean()),
		confirmedFlags: v.optional(v.array(v.number())),
		expectedRevisions: v.optional(v.array(v.number()))
	},
	handler: async (ctx, args) => {
		const { user } = await getActor(ctx);
		const stored = await ctx.db.get(args.jobId);
		if (
			!stored ||
			stored.createdByUserId !== user._id ||
			stored.documentId !== args.documentId ||
			stored.moduleId !== args.moduleId ||
			stored.status !== 'ready' ||
			stored.dismissedAt
		)
			throw new ConvexError('Run is not available for saving');
		const source = await ctx.db.get(args.documentId);
		if (stored.sourceIndexedAt !== source?.metadata?.indexedAt)
			throw new ConvexError('Source was reindexed; regenerate before saving');
		const job = await hydrateGenerationJob(ctx, stored);
		if (
			new Set(args.candidateIndexes).size !== args.candidateIndexes.length ||
			args.candidateIndexes.some(
				(i) =>
					!Number.isInteger(i) ||
					i < 0 ||
					i >= job.candidates.length ||
					stored.savedCandidateIndexes?.includes(i) ||
					stored.skippedCandidateIndexes?.includes(i)
			)
		)
			throw new ConvexError('Invalid or already saved selection. Check for skipped questions.');
		const candidates = args.candidateIndexes.map((i) => job.candidates[i]);
		if (
			stored.production &&
			args.status === 'published' &&
			args.expectedRevisions?.length !== candidates.length
		)
			throw new ConvexError('Confirm the current selection before publishing.');
		if (
			args.status === 'published' &&
			stored.production &&
			reviewFlags(job.candidates, stored.production.editorial?.flaggedIndexes).some(
				(i) => args.candidateIndexes.includes(i) && !args.confirmedFlags?.includes(i)
			)
		)
			throw new ConvexError(
				'Review the flagged questions against their sources before publishing.'
			);
		if (
			args.expectedRevisions &&
			candidates.some((c, i) => (c.metadata.curatorRevision ?? 0) !== args.expectedRevisions?.[i])
		)
			throw new ConvexError('A selected draft changed in another window. Review it again.');
		if (
			candidates.some(
				(c) =>
					!c.questionType ||
					(c.metadata.harnessVersion !== HARNESS_VERSION &&
						!(
							c.metadata.harnessVersion === 'question-types-v36' &&
							!stored.production &&
							args.status !== 'published'
						))
			)
		)
			throw new ConvexError('These drafts use an older quality harness. Regenerate before saving.');
		if (candidates.length === 0) return { insertedIds: [], insertedCount: 0 };
		await ctx.db.patch(args.jobId, {
			savedCandidateIndexes: [...(stored.savedCandidateIndexes ?? []), ...args.candidateIndexes],
			pending:
				(stored.savedCandidateIndexes?.length ?? 0) + args.candidateIndexes.length <
				job.candidates.length,
			updatedAt: Math.max(Date.now(), stored.updatedAt + 1)
		});
		if (candidates.length > MAX_GENERATED_QUESTIONS) {
			throw new Error(`Save at most ${MAX_GENERATED_QUESTIONS} questions at a time`);
		}
		const { identity, module, classDoc } = await assertSaveAccess(ctx, {
			moduleId: args.moduleId,
			documentId: args.documentId
		});
		if ((module.questionCount ?? 0) + candidates.length > MAX_QUESTIONS_PER_MODULE) {
			throw new ConvexError(
				`Module limit reached. Save at most ${Math.max(0, MAX_QUESTIONS_PER_MODULE - (module.questionCount ?? 0))} more questions in this module.`
			);
		}

		const inventory = await moduleInventory(ctx, args, true);
		const { questions: existing, nextOrder: order } = inventory;
		const current = selectionRisks(
			inventory,
			candidates.map((candidate, i) => ({ candidate, index: args.candidateIndexes[i] }))
		);
		const compare = duplicateScorer();
		const earlier: typeof inventory.existingQuestions = [];
		let nextOrder = order;
		const status = args.status ?? 'draft';
		const insertedIds: Id<'question'>[] = [];

		const previousPositions = existing
			.filter((q) => !q.deletedAt && q.status !== 'archived')
			.map(answerPosition);
		const conflicts: number[] = [];
		for (const [i, candidate] of candidates.entries()) {
			if (
				!mechanicalCandidateGate(candidate).pass ||
				candidate.metadata.jobId !== args.jobId ||
				(stored.sourceMode === 'pages' &&
					candidate.sourcePageNumbers.some((n) => !stored.selectedPageNumbers?.includes(n)))
			)
				throw Error('Check the answer and citations before saving.');
			if (
				status === 'published' &&
				candidate.metadata.curatorEditedAt &&
				!args.confirmEditedEvidence
			)
				throw new ConvexError(
					'Confirm the edited questions against their source before publishing.'
				);
			if (candidate.metadata.sourceDocumentId !== args.documentId) {
				throw new Error('Candidate source document does not match this save request');
			}
			if (
				current.high.includes(args.candidateIndexes[i]) ||
				compare(candidate, earlier).risk === 'high'
			) {
				conflicts.push(args.candidateIndexes[i]);
				continue;
			}
			const insert = candidateToQuestionInsert(
				candidate,
				args.moduleId,
				nextOrder,
				previousPositions
			);
			previousPositions.push(answerPosition(insert));
			const id = await ctx.db.insert('question', {
				...insert,
				status,
				searchText: insert.searchText.replace(' draft ', ` ${status} `)
			});
			await syncDecision(ctx, id);
			insertedIds.push(id);
			earlier.push({
				_id: id,
				stem: insert.stem,
				options: insert.options.map((option) => `${option.id}:${option.text}`),
				correctAnswers: insert.correctAnswers,
				rationale: insert.rationale,
				status,
				searchText: insert.searchText,
				objective: candidate.objective
			});
			nextOrder++;
		}

		// One transaction rolls back the whole batch and reports every conflicting pick.
		if (conflicts.length) throw new ConvexError({ code: 'STUDIO_OVERLAP', indexes: conflicts });
		if (status === 'published' && current.medium.some((i) => !args.confirmedFlags?.includes(i)))
			throw new ConvexError(
				'Coverage changed. Reopen Publish and check the new possible overlaps.'
			);
		if (insertedIds.length > 0) {
			await adjustModuleQuestionCount(
				ctx,
				args.moduleId,
				insertedIds.length,
				status === 'published' ? insertedIds.length : 0
			);
			const actor = user;
			if (actor) {
				await applyQuestionCreationDeltaAndEvaluateBadges(ctx, {
					userId: actor._id,
					classId: classDoc._id,
					questionsCreatedDelta: insertedIds.length,
					occurredAt: Date.now()
				});
			}
		}

		await ctx.scheduler.runAfter(0, internal.aiTelemetry.capture, {
			event: 'question_generation_saved',
			distinctId: identity.subject,
			properties: {
				job_id: args.jobId,
				selected_count: insertedIds.length,
				accepted_count: job.candidates.length,
				requested_count: job.requestedCount,
				harness_version: candidates[0].metadata.harnessVersion
			}
		});
		return { insertedIds, insertedCount: insertedIds.length };
	}
});

/** A pass stays visible to the owner, releases its coverage and can be undone until close. */
export const setSkipped = authCuratorMutation({
	args: {
		jobId: v.id('questionStudioJobs'),
		candidateIndex: v.number(),
		skipped: v.boolean(),
		expectedRevision: v.number()
	},
	returns: v.null(),
	handler: async (ctx, { jobId, candidateIndex, skipped, expectedRevision }) => {
		const job = await ctx.db.get(jobId);
		if (
			!job ||
			job.createdByUserId !== ctx.user._id ||
			job.status !== 'ready' ||
			job.dismissedAt ||
			!job.production ||
			(ctx.user.role !== 'dev' && ctx.user.cohortId !== job.cohortId)
		)
			throw Error('Run is not available for review');
		if (!Number.isInteger(candidateIndex) || job.savedCandidateIndexes?.includes(candidateIndex))
			throw Error('This question has already been saved or is unavailable.');
		const row = await ctx.db
			.query('questionStudioJobCandidates')
			.withIndex('by_jobId_index', (q) => q.eq('jobId', jobId).eq('index', candidateIndex))
			.unique();
		if (!row || (row.candidate.metadata.curatorRevision ?? 0) !== expectedRevision)
			throw Error('The draft changed. Review it again.');
		const next = new Set(job.skippedCandidateIndexes);
		if (skipped) next.add(candidateIndex);
		else {
			const inventory = await moduleInventory(
				ctx,
				{
					jobId,
					moduleId: job.moduleId,
					documentId: job.documentId
				},
				true
			);
			const pendingHere = (await candidateRows(ctx, jobId))
				.filter(
					(r) =>
						r.index !== candidateIndex &&
						!job.savedCandidateIndexes?.includes(r.index) &&
						!next.has(r.index)
				)
				.map((r) => r.candidate);
			if (
				courseMatcher(inventory.courseQuestions)(row.candidate)[0]?.risk === 'high' ||
				scoreDuplicateRisk(row.candidate, inventory.existingQuestions, [
					...inventory.pendingCandidates,
					...pendingHere
				]).risk === 'high'
			)
				throw Error('A new question already covers this decision.');
			next.delete(candidateIndex);
		}
		await ctx.db.patch(jobId, {
			skippedCandidateIndexes: [...next],
			updatedAt: Math.max(Date.now(), job.updatedAt + 1)
		});
		return null;
	}
});
