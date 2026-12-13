import { expect, test } from 'vitest';
import { api, internal } from '../src/convex/_generated/api';
import type { Id } from '../src/convex/_generated/dataModel';
import { coverageText } from '../src/convex/questionStudio/coverage';
import { HARNESS_VERSION } from '../src/convex/questionStudio/quality';
import { setup } from './questionStudio.fixtures';

const { jobs, preflight, saving } = api.questionStudio;
const { bulk, write, duplicate, order } = api.questions;
const statement =
	'For a fixed displacement, the angular value is inversely proportional to the viewing distance. Doubling the viewing distance halves the measured angle.';
const question = {
	type: 'multiple_choice',
	stem: '<p>What happens to the angle for a fixed displacement when the viewing distance doubles?</p>',
	options: ['It halves', 'It doubles', 'It is constant', 'It quadruples'].map((text) => ({ text })),
	correctAnswers: ['0'],
	rationale: statement,
	aiGenerated: false,
	metadata: {},
	order: 0,
	status: 'published',
	updatedAt: 1
};

async function fixture() {
	const { t, ids, owner } = await setup();
	const { sibling, elsewhere, book } = await t.run(async (ctx) => {
		const parent = (await ctx.db.get(ids.moduleId))!;
		const course = (await ctx.db.get(parent.classId))!;
		const other = await ctx.db.insert('class', {
			name: 'Elsewhere',
			metadata: {},
			updatedAt: 1,
			cohortId: ids.cohortId,
			semesterId: course.semesterId,
			code: 'B',
			description: 'other',
			order: 1
		});
		const module = {
			metadata: {},
			updatedAt: 1,
			status: 'published',
			cohortId: ids.cohortId,
			description: 'a different lecture',
			order: 2,
			questionCount: 0
		};
		await ctx.db.patch(ids.moduleId, { status: 'published' });
		const sibling = await ctx.db.insert('module', {
			...module,
			title: 'Fundamentals',
			classId: parent.classId
		});
		const elsewhere = await ctx.db.insert('module', {
			...module,
			title: 'Other class',
			classId: other
		});
		const book = await ctx.db.insert('contentLib', {
			title: 'Another source',
			cohortId: ids.cohortId,
			updatedAt: 1,
			metadata: { indexedAt: 1 }
		});
		return { sibling, elsewhere, book };
	});
	const scope = { moduleId: ids.moduleId, documentId: ids.documentId };
	const read = () => owner.query(preflight.getCoverage, scope);
	const launch = (moduleId = scope.moduleId, documentId = scope.documentId) =>
		owner.mutation(jobs.createGenerationJob, {
			moduleId,
			documentId,
			requestedCount: 1,
			counts: { learn: 1, clinical: 0, criticalThinking: 0 },
			sourceMode: 'pages',
			selectedPageNumbers: [1],
			sourceIndexedAt: 1
		});
	async function makeDraft(
		jobId: Id<'questionStudioJobs'>,
		running = false,
		stem = 'If the viewing distance is doubled, what happens to angular size?'
	) {
		await t.run(async (ctx) => {
			const job = (await ctx.db.get(jobId))!;
			await ctx.db.patch(jobId, {
				status: running ? 'running' : 'ready',
				candidateCount: 1,
				production: {
					workflowId: 'test',
					harnessVersion: HARNESS_VERSION,
					editorial: running ? undefined : { checked: 1, flaggedIndexes: [], suggestions: 0 },
					round: 1,
					attempted: 1,
					withheld: 0,
					budgetUsd: 1,
					reservedUsd: 0,
					reserve: [],
					reasons: []
				}
			});
			await ctx.db.insert('questionStudioJobCandidates', {
				jobId,
				cohortId: ids.cohortId,
				index: 0,
				createdAt: 1,
				candidate: {
					stem,
					rationale: statement,
					correctAnswers: ['It halves'],
					options: question.options.map((o) => o.text),
					type: 'multiple_choice',
					topicId: 'size',
					topicTitle: 'Distance',
					questionType: 'learn',
					sourcePageNumbers: [1],
					sourceCitations: [
						{
							pageNumber: 1,
							chunkIndex: 0,
							chunkTitle: 'page 1',
							noteFile: 'book',
							citationId: 'p1c0',
							quote: statement,
							anchor: 'halves the measured angle'
						}
					],
					similarQuestionIds: [],
					duplicateRisk: 'low',
					metadata: {
						jobId,
						sourceDocumentId: job.documentId,
						model: 'test',
						harnessVersion: HARNESS_VERSION,
						reviewMode: 'independent'
					}
				}
			});
		});
	}
	return { t, ids, owner, sibling, elsewhere, book, scope, read, launch, makeDraft };
}

test('uncited coverage follows edits, duplication, moves, status changes, bulk import and deletion', async () => {
	const { owner, t, sibling, elsewhere, read } = await fixture();
	const id = await owner.mutation(write.insertQuestion, { ...question, moduleId: sibling });
	const counts = async (n: number) =>
		expect(await read()).toMatchObject({
			courseCount: n,
			relatedCount: 0,
			moduleCount: 0,
			pages: []
		});
	await counts(1);
	const initial = (await t.run((ctx) => ctx.db.get(id)))!;
	const get = () =>
		t.run((ctx) =>
			ctx.db
				.query('questionDecisions')
				.withIndex('by_question', (q) => q.eq('questionId', id))
				.unique()
		);
	expect(await get()).toMatchObject({ stem: question.stem.slice(3, -4), answer: 'It halves' });
	await owner.mutation(write.updateQuestion, {
		questionId: id,
		moduleId: sibling,
		type: initial.type,
		stem: 'A different stem',
		options: initial.options,
		correctAnswers: [initial.options[1].id],
		rationale: 'Explanation changed',
		status: 'draft'
	});
	expect(await get()).toMatchObject({
		answer: 'It doubles',
		rationale: 'Explanation changed',
		stem: 'A different stem',
		status: 'draft'
	});
	const copy = await owner.mutation(duplicate.duplicateQuestion, { questionId: id });
	await counts(2);
	await owner.mutation(order.moveQuestionsToModule, {
		sourceModuleId: sibling,
		targetModuleId: elsewhere,
		questionIds: [id]
	});
	await counts(1);
	expect((await get())?.moduleId).toBe(elsewhere);
	await owner.mutation(bulk.bulkUpdateQuestionStatus, {
		moduleId: sibling,
		questionIds: [copy],
		status: 'archived'
	});
	await counts(0);
	await owner.mutation(bulk.bulkPublishQuestions, { moduleId: sibling, questionIds: [copy] });
	await counts(1);
	await owner.mutation(bulk.bulkDeleteQuestions, { moduleId: sibling, questionIds: [copy] });
	await counts(0);
	await owner.mutation(bulk.bulkInsertQuestions, {
		moduleId: sibling,
		questions: [question, question]
	});
	await counts(2);
	await owner.mutation(write.deleteQuestion, { questionId: id, moduleId: elsewhere });
	expect(await get()).toBeNull();
});

test('a class match can interrupt a later save and can be inspected without attributing an uncited page', async () => {
	const { t, owner, scope, sibling, elsewhere, launch, makeDraft } = await fixture();
	const jobId = await launch();
	await makeDraft(jobId);
	const compare = () => owner.query(preflight.compareCandidate, { jobId, candidateIndex: 0 });
	await owner.mutation(write.insertQuestion, { ...question, moduleId: elsewhere });
	expect(await compare()).toEqual([]);
	const q = await owner.mutation(write.insertQuestion, { ...question, moduleId: sibling });
	expect(await compare()).toMatchObject([
		{ origin: 'Fundamentals · Published', answer: 'It halves', pages: [], risk: 'high' }
	]);
	const save = () =>
		owner.mutation(saving.saveSelectedCandidates, { ...scope, jobId, candidateIndexes: [0] });
	await expect(save()).rejects.toThrow('STUDIO_OVERLAP');
	expect((await t.run((ctx) => ctx.db.get(jobId)))?.savedCandidateIndexes).toBeUndefined();
	const skip = (skipped: boolean) =>
		owner.mutation(saving.setSkipped, { jobId, candidateIndex: 0, expectedRevision: 0, skipped });
	await skip(true);
	await expect(skip(false)).rejects.toThrow('already covers');
	await owner.mutation(write.deleteQuestion, { questionId: q, moduleId: sibling });
	await skip(false);
	const { insertedIds } = await save();
	const row = await t.run((ctx) =>
		ctx.db
			.query('questionDecisions')
			.withIndex('by_question', (q) => q.eq('questionId', insertedIds[0]))
			.unique()
	);
	expect(row).toMatchObject({ moduleId: scope.moduleId, status: 'draft', answer: 'It halves' });
});

test('a wave releases a slot if an earlier class question tests the same rule under a new stem', async () => {
	const { t, owner, sibling, launch, makeDraft } = await fixture();
	const jobId = await launch();
	await makeDraft(jobId, true);
	await owner.mutation(write.insertQuestion, { ...question, moduleId: sibling });
	await t.mutation(internal.questionStudio.reconcile.applyReview, {
		jobId,
		screenedCount: 0,
		round: 1,
		removed: []
	});
	const job = await t.run((ctx) => ctx.db.get(jobId));
	expect(job).toMatchObject({
		candidateCount: 0,
		blockedDuplicateCount: 1,
		production: { withheld: 1 }
	});
});

test('open sibling runs on other documents reserve decisions without stealing pages from this source', async () => {
	const { owner, t, book, elsewhere, sibling, launch, makeDraft, read } = await fixture();
	const hidden = await launch(elsewhere, book);
	await makeDraft(hidden);
	expect((await read()).pending).toBe(0);
	const jobId = await launch(sibling, book);
	await t.run((ctx) =>
		ctx.db.patch(jobId, {
			status: 'running',
			production: {
				workflowId: 'plan',
				round: 0,
				attempted: 0,
				withheld: 0,
				budgetUsd: 1,
				reservedUsd: 0,
				reserve: [{ type: 'learn', title: 'Distance', objective: 'Angular size', pages: [1] }],
				reasons: []
			}
		})
	);
	expect(await read()).toMatchObject({ assigned: 1, pending: 0, pages: [] });
	await makeDraft(jobId);
	expect(await read()).toMatchObject({ assigned: 0, pending: 1, pages: [] });
	const local = await launch();
	await makeDraft(local);
	expect(
		await owner.query(preflight.compareCandidate, { jobId: local, candidateIndex: 0 })
	).toMatchObject([{ risk: 'high', origin: 'Other open run', pages: [] }]);
	await owner.mutation(jobs.clearCurrentGenerationJob, { jobId });
	expect(await read()).toMatchObject({ pending: 1, pages: [{ page: 1, pending: 1 }] });
});

test('the historical index is paged, independent of source links and safe to run twice', async () => {
	const { t, sibling, read } = await fixture();
	await t.run(async (ctx) => {
		for (const status of ['published', 'draft', 'archived'])
			await ctx.db.insert('question', {
				...question,
				status,
				moduleId: sibling,
				options: question.options.map((o, i) => ({ ...o, id: 'id' + i })),
				correctAnswers: ['id0']
			});
	});
	const run = async () => {
		let updates = 0;
		let cursor: string | undefined;
		for (let i = 0; i < 6; i++) {
			const res: { updated: number; cursor: string; done: boolean } = await t.mutation(
				internal.migrations.questions.backfillStudioDecisions,
				{ batchSize: 1, continueAutomatically: false, cursor }
			);
			updates += res.updated;
			if (res.done) return updates;
			cursor = res.cursor;
		}
		throw Error('Backfill did not terminate');
	};
	expect(await run()).toBe(2);
	expect(await run()).toBe(0);
	expect(await read()).toMatchObject({ courseCount: 2, relatedCount: 0, pages: [] });
});

test('worker messages preserve all exclusions without unrelated source passages or full questions', async () => {
	const { owner, scope, t, sibling, book, launch, makeDraft } = await fixture();
	await owner.mutation(write.insertQuestion, { ...question, moduleId: sibling });
	await owner.mutation(write.insertQuestion, { ...question, moduleId: scope.moduleId });
	await makeDraft(await launch(sibling, book));
	await t.run((ctx) =>
		ctx.db.patch(scope.documentId, {
			metadata: {
				indexedAt: 1,
				storageProvider: 'r2',
				ingestionStatus: 'indexed',
				ragEntryId: 'entry'
			}
		})
	);
	const { getWorkerContext, getGenerationContext } = internal.questionStudio.context;
	const args = { ...scope, clerkUserId: 'owner', includeCourse: true };
	const all = await t.query(getGenerationContext, args);
	const worker = await t.query(getWorkerContext, args);
	const expected = [...all.existingQuestions, ...all.pendingCandidates].map(coverageText);
	expect(expected).toHaveLength(3);
	expect(worker).toEqual({
		document: all.document,
		exclusions: expected,
		reservedObjectives: all.reservedObjectives
	});
	expect(JSON.stringify(worker)).not.toContain(statement);
	expect(
		(await t.query(getWorkerContext, { ...args, includeCourse: false })).exclusions
	).toHaveLength(2);
	await expect(t.query(getWorkerContext, { ...args, clerkUserId: 'missing' })).rejects.toThrow(
		'User not found'
	);
});

test('publication checks pick up new possible overlaps and require acknowledgement in the transaction', async () => {
	const { t, owner, scope, launch, makeDraft } = await fixture();
	const jobId = await launch();
	await makeDraft(jobId);
	const picks = { jobId, candidateIndexes: [0] };
	const preflightNow = () => owner.query(preflight.checkSelection, picks);
	expect((await preflightNow()).medium).toEqual([]);
	await expect(
		owner.query(preflight.checkSelection, { jobId, candidateIndexes: [0, 0] })
	).rejects.toThrow('Selection unavailable');
	const id = await owner.mutation(write.insertQuestion, {
		...question,
		moduleId: scope.moduleId,
		stem: 'How does transmitted power change across a neutral filter of density 0.3?',
		rationale: 'This filter passes half the incident power.'
	});
	expect(await preflightNow()).toMatchObject({ medium: [0], high: [] });
	const publish = (confirmedFlags: number[]) =>
		owner.mutation(saving.saveSelectedCandidates, {
			...scope,
			...picks,
			status: 'published',
			confirmedFlags,
			expectedRevisions: [0]
		});
	await expect(publish([])).rejects.toThrow('Coverage changed');
	expect((await t.run((ctx) => ctx.db.get(jobId)))?.savedCandidateIndexes).toBeUndefined();
	const original = (await t.run((ctx) => ctx.db.get(id)))!;
	const other = await owner.mutation(write.insertQuestion, {
		...question,
		stem: 'If the viewing distance is doubled, what happens to angular size?',
		moduleId: scope.moduleId
	});
	expect(await preflightNow()).toMatchObject({ high: [0], medium: [] });
	await expect(publish([0])).rejects.toThrow('STUDIO_OVERLAP');
	await owner.mutation(write.deleteQuestion, { questionId: other, moduleId: scope.moduleId });
	expect((await publish([0])).insertedCount).toBe(1);
	expect((await t.run((ctx) => ctx.db.get(id)))?.stem).toBe(original.stem);
	await expect(preflightNow()).rejects.toThrow('Selection unavailable');
});
