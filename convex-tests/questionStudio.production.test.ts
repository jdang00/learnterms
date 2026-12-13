import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { api, internal } from '../src/convex/_generated/api';
import type { Id } from '../src/convex/_generated/dataModel';
import { runDuration, type Objective } from '../src/convex/questionStudio/coverage';
import { HARNESS_VERSION, PREVIOUS_VERSION } from '../src/convex/questionStudio/version';
import { runBudget, type QuestionCounts } from '../src/convex/questionStudio/questionTypes';
import type { CandidateQuestion, GenerationPlan } from '../src/convex/questionStudio/shared';
import { setup } from './questionStudio.fixtures';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());
const studio = api.questionStudio;
const { production, reconcile, jobs, tokenBudget } = internal.questionStudio;
const mix = (learn: number, clinical = 0, criticalThinking = 0) => ({
	learn,
	clinical,
	criticalThinking
});

function pool(counts: QuestionCounts, start = 100): Objective[] {
	let n = start;
	return (Object.keys(counts) as Array<keyof QuestionCounts>).flatMap((type) =>
		Array.from({ length: counts[type] }, () => {
			const i = n++;
			return {
				type,
				title: 'Topic ' + i,
				objective: 'Identify discriminator' + i + ' using finding' + i,
				pages: [1]
			};
		})
	);
}

async function fixture(legacy = false) {
	const { t, ids, owner } = await setup();
	const destination = { moduleId: ids.moduleId, documentId: ids.documentId };
	async function create(counts: QuestionCounts, objectives: Objective[], as = owner) {
		const requestedCount = counts.learn + counts.clinical + counts.criticalThinking;
		const jobId = await as.mutation(studio.jobs.createGenerationJob, {
			...destination,
			requestedCount,
			counts,
			sourceMode: 'pages',
			sourceIndexedAt: 1,
			selectedPageNumbers: [1]
		});
		await t.run((ctx) =>
			ctx.db.patch(jobId, {
				status: 'running',
				production: {
					workflowId: 'test',
					harnessVersion: legacy ? undefined : HARNESS_VERSION,
					round: 0,
					attempted: 0,
					withheld: 0,
					budgetUsd: runBudget(requestedCount),
					reservedUsd: 0,
					reserve: [],
					reasons: []
				}
			})
		);
		await t.mutation(production.installPlan, {
			jobId,
			objectives,
			warnings: [],
			supportPages: { learn: [1], clinical: [1], criticalThinking: [1] }
		});
		return jobId;
	}
	const get = (jobId: Id<'questionStudioJobs'>) =>
		owner.query(studio.jobs.getGenerationJob, { jobId });
	const wave = (jobId: Id<'questionStudioJobs'>) => t.mutation(production.nextWave, { jobId });
	const claim = (jobId: Id<'questionStudioJobs'>, workerIndex: number) =>
		t.mutation(jobs.claimWorker, { jobId, workerIndex });
	function candidates(
		jobId: Id<'questionStudioJobs'>,
		plan: GenerationPlan,
		workerIndex: number
	): CandidateQuestion[] {
		const batch = plan.workerBatches[workerIndex];
		return plan.topicAllocations
			.filter((a) => a.taskId === batch.taskId)
			.map((a) => {
				const tag = a.notes.match(/\d+/)![0];
				return {
					stem: 'Which sign' + tag + ' explains change' + tag + '?',
					type: 'multiple_choice',
					options: ['answer' + tag, 'second', 'third', 'fourth'],
					correctAnswers: ['answer' + tag],
					rationale: 'Factor' + tag + ' accounts for change' + tag + '.',
					questionType: a.questionType,
					topicId: a.topicId,
					topicTitle: a.topicTitle,
					objective: a.notes,
					sourcePageNumbers: [1],
					sourceCitations: [
						{
							citationId: 'p1c0',
							pageNumber: 1,
							noteFile: 'test',
							chunkTitle: 'Example',
							chunkIndex: 0,
							quote: 'A causal relationship ' + tag,
							anchor: 'A causal relationship'
						}
					],
					duplicateRisk: 'low',
					similarQuestionIds: [],
					metadata: {
						jobId,
						sourceDocumentId: ids.documentId,
						model: 'test',
						harnessVersion: legacy ? PREVIOUS_VERSION : HARNESS_VERSION,
						reviewMode: 'independent'
					}
				};
			});
	}
	function commit(
		jobId: Id<'questionStudioJobs'>,
		workerIndex: number,
		items: CandidateQuestion[],
		failures?: { slotId: string; reasons: string[]; previous?: string }[]
	) {
		return t.mutation(production.commitBatch, {
			jobId,
			workerIndex,
			candidates: items,
			failed: false,
			reasons: failures?.flatMap((f) => f.reasons) ?? [],
			failures
		});
	}
	return { t, ids, destination, owner, create, get, wave, claim, candidates, commit };
}

test('60 mixed items survive concurrent workers, replay, review, private save and explicit publish', async () => {
	const { t, create, get, wave, claim, candidates, commit, owner, destination } = await fixture();
	const counts = mix(30, 18, 12);
	const jobId = await create(counts, pool(counts));
	const workers = await wave(jobId);
	expect(workers).toHaveLength(20);
	const plan = (await get(jobId))!.plan!;
	const progress = await owner.query(studio.jobs.getGenerationJob, { jobId, progressOnly: true });
	expect(progress?.workerBatchCount).toBe(20);
	expect(progress?.plan?.topicAllocations).toHaveLength(0);
	expect(progress?.production?.reserve).toHaveLength(0);
	await Promise.all(
		[...workers].reverse().map(async (i) => {
			expect(await claim(jobId, i)).toBeTruthy();
			expect(await claim(jobId, i)).toBeNull();
			const items = candidates(jobId, plan, i);
			if (i === 0) items[0].rationale = 'This factor is listed among the causes of the change.';
			await commit(jobId, i, items);
			await commit(jobId, i, items);
		})
	);
	await t.mutation(reconcile.applyReview, { jobId, round: 1, screenedCount: 0, removed: [] });
	expect(await t.mutation(production.nextWave, { jobId, finalCheck: true })).toEqual([]);
	const preview = (await get(jobId))!;
	expect(preview.status).toBe('running');
	const note = 'Check the inferred difference in this explanation.';
	const suggestion = 'Use the stated rule to compare the outcomes.';
	const results = preview.candidates.map((c, i) =>
		i === 1
			? {
					id: c.topicId,
					note,
					suggestion,
					uncertainEvidence: true,
					stem: 'Edited stem',
					options: c.options
				}
			: { id: c.topicId }
	);
	const finalize = internal.questionStudio.finalReview.complete;
	await t.mutation(finalize, { jobId, results });
	await t.mutation(finalize, { jobId, results: [] });
	const job = (await get(jobId))!;
	expect(job.production?.editorial).toMatchObject({
		checked: 60,
		flaggedIndexes: [1],
		suggestions: 1
	});
	expect(job.candidates[1]).toEqual(preview.candidates[1]);
	const reviews = await owner.query(studio.jobs.getGenerationJobReviews, { jobId });
	expect(reviews[1]).toMatchObject({
		editorialNote: note,
		verdict: 'revise',
		sourceSupport: 'partial',
		revisedRationale: suggestion,
		revisedStem: 'Edited stem',
		revisedOptions: preview.candidates[1].options
	});
	expect(job.status).toBe('ready');
	expect(job.candidates).toHaveLength(60);
	expect(await owner.query(studio.jobs.listReviewDrafts, { jobId })).toEqual(job.candidates);
	expect(
		(await owner.query(studio.jobs.getGenerationJob, { jobId, progressOnly: true }))?.candidates
	).toEqual([]);
	expect(job.completedWorkerCount).toBe(20);
	expect(job.plan?.topicAllocations).toEqual([]);
	expect(job.plan?.workerBatches).toEqual([]);
	expect(job.production?.reserve).toEqual([]);
	expect(job.plan?.coverageNotes.length).toBeGreaterThan(0);
	expect(job.candidates[0].objective).toBeTruthy();
	expect(job.production!.withheld).toBe(0);
	const args = { jobId, ...destination };
	const publishArgs = { ...args, status: 'published' as const, expectedRevisions: [0] };
	const caution = job.candidates.findIndex((q) => q.rationale.includes('listed among'));
	expect(caution).toBeGreaterThanOrEqual(0);
	await expect(
		owner.mutation(studio.saving.saveSelectedCandidates, {
			...publishArgs,
			candidateIndexes: [caution],
			confirmedFlags: []
		})
	).rejects.toThrow('flagged questions');
	const save = studio.saving.saveSelectedCandidates;
	const { insertedIds } = await owner.mutation(save, { ...args, candidateIndexes: [0] });
	expect((await t.run((ctx) => ctx.db.get(insertedIds[0])))?.status).toBe('draft');
	await expect(
		owner.mutation(studio.saving.saveSelectedCandidates, {
			...args,
			candidateIndexes: [1],
			status: 'published'
		})
	).rejects.toThrow('Confirm the current selection');
	await expect(
		owner.mutation(studio.saving.saveSelectedCandidates, {
			...publishArgs,
			candidateIndexes: [1],
			confirmedFlags: [0]
		})
	).rejects.toThrow('flagged questions');
	const { insertedIds: published } = await owner.mutation(studio.saving.saveSelectedCandidates, {
		...publishArgs,
		confirmedFlags: [1],
		candidateIndexes: [1]
	});
	const question = await t.run((ctx) => ctx.db.get(published[0]));
	expect(question?.status).toBe('published');
	expect(question?.metadata.generation?.objective).toBe(job.candidates[1].objective);
	expect((await owner.query(studio.jobs.listOpenRuns, {}))[0].saved).toBe(2);
}, 20000);

test('unsaved candidates and in-flight objectives are shared across curators, while closing is owner-only', async () => {
	const { t, owner, create, get, wave, claim, candidates, commit } = await fixture();
	const first = await create(mix(1), pool(mix(1)));
	await wave(first);
	const other = t.withIdentity({ subject: 'other' });
	const second = await create(mix(1), pool(mix(2)), other);
	await wave(second);
	const firstItems = candidates(first, (await get(first))!.plan!, 0);
	const secondItems = candidates(second, (await get(second))!.plan!, 0);
	expect(secondItems[0].objective).not.toBe(firstItems[0].objective);
	await claim(first, 0);
	await claim(second, 0);
	secondItems[0].stem = firstItems[0].stem;
	await Promise.all([commit(first, 0, firstItems), commit(second, 0, secondItems)]);
	await wave(first);
	await wave(second);
	const runs = await Promise.all([get(first), get(second)]);
	expect(runs.map((j) => j!.candidateCount).sort()).toEqual([0, 1]);
	expect(runs.reduce((n, j) => n + (j!.blockedDuplicateCount ?? 0), 0)).toBe(1);
	const winner = runs.find((j) => j?.candidateCount === 1)!;
	const actor = winner._id === first ? owner : other;
	const stranger = actor === owner ? other : owner;
	expect(await stranger.query(studio.jobs.listOpenRuns, {})).toEqual([]);
	await expect(
		stranger.mutation(studio.jobs.clearCurrentGenerationJob, { jobId: winner._id })
	).rejects.toThrow('Unauthorized');
	const third = await create(mix(1), pool(mix(2)));
	expect((await get(third))?.production?.reserve.map((o) => o.objective)).not.toContain(
		winner.candidates[0].objective
	);
	await actor.mutation(studio.jobs.clearCurrentGenerationJob, { jobId: winner._id });
	expect((await get(third))?.status).toBe('running');
});

test('the same source follows assignments, unsaved drafts and saved citations into sibling modules without counting them against capacity', async () => {
	const { t, ids, owner, create, get, wave, claim, candidates, commit, destination } =
		await fixture();
	const moduleId = await t.run(async (ctx) => {
		const m = (await ctx.db.get(ids.moduleId))!;
		return ctx.db.insert('module', {
			title: 'Other module',
			classId: m.classId,
			cohortId: m.cohortId,
			metadata: {},
			order: 1,
			description: '',
			status: 'draft',
			updatedAt: 1,
			questionCount: 0
		});
	});
	const counts = () =>
		owner.query(studio.preflight.getCoverage, { moduleId, documentId: ids.documentId });
	const jobId = await create(mix(1), pool(mix(1)));
	await wave(jobId);
	expect(await counts()).toMatchObject({
		moduleCount: 0,
		assigned: 1,
		pages: [{ page: 1, active: true }]
	});
	await claim(jobId, 0);
	await commit(jobId, 0, candidates(jobId, (await get(jobId))!.plan!, 0));
	await wave(jobId);
	expect(await counts()).toMatchObject({
		moduleCount: 0,
		pending: 1,
		assigned: 0,
		pages: [{ page: 1, pending: 1, active: false }]
	});
	const toggle = (skipped: boolean) =>
		owner.mutation(studio.saving.setSkipped, {
			jobId,
			candidateIndex: 0,
			expectedRevision: 0,
			skipped
		});
	await toggle(true);
	expect((await counts()).pages).toHaveLength(0);
	await toggle(false);
	const { insertedIds } = await owner.mutation(studio.saving.saveSelectedCandidates, {
		jobId,
		...destination,
		candidateIndexes: [0]
	});
	expect(await counts()).toMatchObject({
		relatedCount: 1,
		moduleCount: 0,
		pending: 0,
		room: 150,
		pages: [{ page: 1, saved: 1, pending: 0, active: false }]
	});
	await t.run(async (ctx) => {
		const q = (await ctx.db.get(insertedIds[0]))!;
		await ctx.db.patch(q._id, { metadata: { ...q.metadata, sources: [] } });
	});
	expect((await counts()).relatedCount).toBe(0);
});

test('a new reading adds only unsatisfied types with in-scope evidence and accepts at most one delivery', async () => {
	const { t, create, get, wave, claim, candidates, commit } = await fixture();
	const jobId = await create(mix(1, 1), pool(mix(1)));
	await wave(jobId);
	await claim(jobId, 0);
	await commit(jobId, 0, candidates(jobId, (await get(jobId))!.plan!, 0));
	const extra = pool(mix(0, 1), 220)[0];
	const args = {
		jobId,
		round: 1,
		objectives: [...pool(mix(1), 120), { ...pool(mix(0, 1), 200)[0], pages: [99] }, extra, extra]
	};
	await t.mutation(production.addGaps, { ...args, round: 0 });
	expect((await get(jobId))!.production!.rescanned).toBeUndefined();
	await t.mutation(production.addGaps, args);
	await t.mutation(production.addGaps, args);
	expect((await get(jobId))!.production!.reserve).toEqual([extra]);
	expect(await wave(jobId)).toEqual([1]);
});

test('removes cross-type repeats, compacts matching reviews and replenishes only the missing type', async () => {
	const { t, owner, create, get, wave, claim, candidates, commit } = await fixture(true);
	const jobId = await create(mix(2, 1), pool(mix(3, 1)));
	const first = await wave(jobId);
	const plan = (await get(jobId))!.plan!;
	for (const i of first) {
		await claim(jobId, i);
		await commit(jobId, i, candidates(jobId, plan, i));
	}
	const before = (await get(jobId))!.candidates;
	const removed = [{ topicId: before[1].topicId, reason: 'Same discriminator.' }];
	for (let i = 0; i < 2; i++)
		await t.mutation(reconcile.applyReview, { jobId, round: 1, screenedCount: 0, removed });
	const middle = (await get(jobId))!;
	expect(middle.candidates.map((q) => q.topicId)).toEqual([before[0].topicId, before[2].topicId]);
	expect(middle.blockedDuplicateCount).toBe(1);
	expect(
		(await owner.query(studio.jobs.getGenerationJobReviews, { jobId })).map((r) => r.candidateIndex)
	).toEqual([0, 1]);
	const [replacement] = await wave(jobId);
	const refill = candidates(jobId, (await get(jobId))!.plan!, replacement);
	expect(refill).toHaveLength(1);
	expect(refill[0].questionType).toBe('learn');
	await claim(jobId, replacement);
	await commit(jobId, replacement, refill);
	expect(await wave(jobId)).toEqual([]);
	expect((await get(jobId))?.candidateCount).toBe(3);
});

test('only a fixable assignment gets one targeted second chance', async () => {
	const { create, get, wave, claim, candidates, commit } = await fixture();
	const jobId = await create(mix(2), pool(mix(2)));
	await wave(jobId);
	const first = candidates(jobId, (await get(jobId))!.plan!, 0);
	await claim(jobId, 0);
	await commit(
		jobId,
		0,
		[],
		[
			{
				slotId: first[0].topicId,
				reasons: ['Weak alternatives. Two fillers.'],
				previous: 'Stem with weak options'
			},
			{ slotId: first[1].topicId, reasons: ['Repeated coverage.'] }
		]
	);
	expect(await wave(jobId)).toEqual([1]);
	const plan = (await get(jobId))!.plan!;
	const retry = plan.topicAllocations.at(-1)!;
	expect(retry.rewriteAdvice).toContain('Two fillers');
	expect(retry.rewriteAdvice).toContain('Stem with weak options');
	expect(retry.notes).toBe(first[0].objective);
	await claim(jobId, 1);
	await commit(jobId, 1, [], [{ slotId: retry.topicId, reasons: ['Weak alternatives.'] }]);
	expect(await wave(jobId)).toEqual([]);
	expect((await get(jobId))?.status).toBe('failed');
});

test('invalid quotes, pages and revisions cannot sneak in, timeout preserves valid work and refuses late writes', async () => {
	const { t, create, get, wave, claim, candidates, commit } = await fixture();
	const jobId = await create(mix(4), pool(mix(4)));
	await wave(jobId);
	const plan = (await get(jobId))!.plan!;
	const items = candidates(jobId, plan, 0);
	items[0].sourceCitations![0].quote = '  ';
	items[1].sourcePageNumbers = [2];
	items[1].sourceCitations![0].pageNumber = 2;
	await claim(jobId, 0);
	await claim(jobId, 1);
	await commit(jobId, 0, items);
	vi.setSystemTime(Date.now() + runDuration(4) + 2000);
	await t.mutation(jobs.expireGenerationJob, { jobId });
	await commit(jobId, 1, candidates(jobId, plan, 1));
	const job = await get(jobId);
	expect(job?.status).toBe('ready');
	expect(job?.candidateCount).toBe(1);
	expect(job?.production?.coverageWarning).toContain('did not finish');
	expect(job?.statusText).toMatch(/3 Learn.*time limit/);
});

test('per-call reservations serialize spending, changed source invalidates an unfinished run', async () => {
	const { t, ids, create, get, wave, claim, candidates, commit } = await fixture();
	const jobId = await create(mix(4), pool(mix(4)));
	await wave(jobId);
	const reservation = { jobId, allowance: 200, userId: 'owner', maxCost: runBudget(4) * 0.6 };
	const outcomes = await Promise.allSettled(
		[0, 1].map(() => t.mutation(tokenBudget.reserveGenerationTokens, reservation))
	);
	expect(outcomes.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
	const plan = (await get(jobId))!.plan!;
	await claim(jobId, 0);
	await claim(jobId, 1);
	await commit(jobId, 0, candidates(jobId, plan, 0));
	await t.run((ctx) => ctx.db.patch(ids.documentId, { metadata: { indexedAt: 2 } }));
	await commit(jobId, 1, candidates(jobId, plan, 1));
	const job = await get(jobId);
	expect(job?.status).toBe('failed');
	expect(job?.candidates).toHaveLength(0);
	expect(job?.statusText).toContain('source changed');
});

test('skipping releases coverage, prevents stale saves and requires new work to stay unique on restore', async () => {
	const { t, owner, create, get, wave, claim, candidates, commit, destination } = await fixture();
	const jobId = await create(mix(1), pool(mix(1)));
	await wave(jobId);
	await claim(jobId, 0);
	await commit(jobId, 0, candidates(jobId, (await get(jobId))!.plan!, 0));
	await wave(jobId);
	const args = { jobId, candidateIndex: 0, skipped: true, expectedRevision: 0 };
	const skip = studio.saving.setSkipped;
	await expect(owner.mutation(skip, { ...args, expectedRevision: 1 })).rejects.toThrow(
		'draft changed'
	);
	await owner.mutation(skip, args);
	await expect(
		owner.mutation(studio.saving.saveSelectedCandidates, {
			...destination,
			jobId,
			candidateIndexes: [0]
		})
	).rejects.toThrow('skipped');
	expect((await owner.query(studio.jobs.listOpenRuns, {}))[0].skipped).toBe(1);
	await owner.mutation(skip, { ...args, skipped: false });
	expect((await get(jobId))!.skippedCandidateIndexes).toEqual([]);
	await owner.mutation(skip, args);
	const other = await create(mix(1), pool(mix(1)), t.withIdentity({ subject: 'other' }));
	expect(await wave(other)).toEqual([0]);
	await claim(other, 0);
	await commit(other, 0, candidates(other, (await get(other))!.plan!, 0));
	await wave(other);
	await expect(owner.mutation(skip, { ...args, skipped: false })).rejects.toThrow('already covers');
});

test('a stronger alternative replaces a weak one only after review and preserves the requested mix', async () => {
	const { t, create, get, wave, claim, candidates, commit, owner } = await fixture(true);
	const jobId = await create(mix(3), pool(mix(5)));
	const workers = await wave(jobId);
	expect(workers).toEqual([0, 1]);
	const plan = (await get(jobId))!.plan!;
	for (const i of workers) {
		await claim(jobId, i);
		const rows = candidates(jobId, plan, i);
		for (const row of rows) row.priority = i === 1 ? 'core' : 'supporting';
		await commit(jobId, i, rows);
	}
	expect((await get(jobId))?.candidates).toHaveLength(3);
	expect(await owner.query(studio.jobs.getGenerationJobReviews, { jobId })).toHaveLength(3);
	const all = await t.query(jobs.getGenerationJobInternal, { jobId, alternates: true });
	expect(all?.candidates).toHaveLength(5);
	const removed = [{ topicId: all!.candidates[0].topicId, reason: 'Repeated decision.' }];
	await t.mutation(reconcile.applyReview, { jobId, screenedCount: 0, round: 1, removed });
	await wave(jobId);
	const job = (await get(jobId))!;
	expect(job.candidates).toHaveLength(3);
	expect(job.candidates.filter((c) => c.priority === 'core')).toHaveLength(2);
	expect(job.production).toMatchObject({
		alternates: 1,
		withheld: 1,
		attempted: 5,
		screenedCount: 3
	});
	expect(job.blockedDuplicateCount).toBe(1);
	expect(
		(await owner.query(studio.jobs.getGenerationJobReviews, { jobId })).map((r) => r.candidateIndex)
	).toEqual([0, 1, 2]);
	expect(
		(await t.query(jobs.getGenerationJobInternal, { jobId, alternates: true }))?.candidates
	).toHaveLength(3);
});

test('an unsaved v36 set remains visible, reserves coverage and can be salvaged only as drafts', async () => {
	const { t, create, get, wave, claim, candidates, commit, owner, destination } = await fixture();
	const objectives = pool(mix(1));
	const jobId = await create(mix(1), objectives);
	await wave(jobId);
	const plan = (await get(jobId))!.plan!;
	await claim(jobId, 0);
	await commit(jobId, 0, candidates(jobId, plan, 0));
	await wave(jobId);
	await t.run(async (ctx) => {
		const row = await ctx.db
			.query('questionStudioJobCandidates')
			.withIndex('by_jobId_index', (q) => q.eq('jobId', jobId))
			.unique();
		await ctx.db.patch(row!._id, {
			candidate: {
				...row!.candidate,
				metadata: { ...row!.candidate.metadata, harnessVersion: 'question-types-v36' }
			}
		});
		await ctx.db.patch(jobId, { pending: undefined, production: undefined });
	});
	expect((await owner.query(studio.jobs.getCurrentGenerationJob, {}))?._id).toBe(jobId);
	expect((await owner.query(studio.jobs.listOpenRuns, {})).map((r) => r.jobId)).toEqual([jobId]);
	const second = await create(mix(1), objectives);
	expect(await wave(second)).toEqual([]);
	expect((await get(second))?.status).toBe('failed');
	const args = { jobId, ...destination, candidateIndexes: [0] };
	await expect(
		owner.mutation(studio.saving.saveSelectedCandidates, { ...args, status: 'published' })
	).rejects.toThrow('older quality');
	const result = await owner.mutation(studio.saving.saveSelectedCandidates, args);
	expect((await t.run((ctx) => ctx.db.get(result.insertedIds[0])))?.status).toBe('draft');
	expect(await owner.query(studio.jobs.listOpenRuns, {})).toHaveLength(0);
});

test('workers require a valid assignment and an actual budget stop is distinct from review text', async () => {
	const { t, create, get, wave, claim } = await fixture();
	const jobId = await create(mix(1), pool(mix(3)));
	await t.run(async (ctx) => {
		const job = (await ctx.db.get(jobId))!;
		await ctx.db.patch(jobId, {
			production: {
				...job.production!,
				reasons: ['The option says credit balance or invalid answer key.']
			}
		});
	});
	expect(await wave(jobId)).toEqual([0]);
	for (const i of [-1, 0.5, 1]) expect(await claim(jobId, i)).toBeNull();
	const stopped = await t.mutation(tokenBudget.reserveGenerationTokens, {
		jobId,
		allowance: 1,
		userId: 'owner',
		maxCost: 2,
		waitForCapacity: true
	});
	expect(stopped?.stopped).toBe(true);
	expect(await wave(jobId)).toEqual([]);
	expect((await get(jobId))?.statusText).toContain('budget');
});
