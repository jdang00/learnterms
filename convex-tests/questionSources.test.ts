import { expect, test } from 'vitest';
import { api, internal } from '../src/convex/_generated/api';
import type { Id } from '../src/convex/_generated/dataModel';
import { citedSources } from '../src/lib/utils/questionSources';
import { setup } from './questionStudio.fixtures';

const indexed = (pageCount: number) => ({
	indexedAt: 1,
	storageProvider: 'r2' as const,
	ingestionStatus: 'indexed' as const,
	pageCount
});

async function fixture() {
	const base = await setup();
	const secondDocumentId = await base.t.run(async (ctx) => {
		await ctx.db.patch(base.ids.moduleId, { status: 'published' });
		await ctx.db.patch(base.ids.documentId, { title: 'Lecture notes', metadata: indexed(10) });
		return ctx.db.insert('contentLib', {
			title: 'Atlas',
			updatedAt: 1,
			cohortId: base.ids.cohortId,
			metadata: indexed(40)
		});
	});
	const args = {
		moduleId: base.ids.moduleId,
		type: 'multiple_choice',
		stem: 'Which answer is correct?',
		options: [{ text: 'A' }, { text: 'B' }],
		correctAnswers: ['0'],
		rationale: 'A is correct because of the evidence.',
		aiGenerated: false,
		status: 'published',
		order: 0,
		metadata: {},
		updatedAt: 1
	};
	const source = {
		sourceDocumentId: base.ids.documentId,
		sourcePageNumbers: [3, 1, 3],
		sourceTitle: 'Untrusted title'
	};
	const second = {
		sourceDocumentId: secondDocumentId,
		sourcePageNumbers: [12],
		sourceTitle: ''
	};
	return { ...base, args, source, second, secondDocumentId };
}

async function updateArgs(
	t: Awaited<ReturnType<typeof fixture>>['t'],
	questionId: Id<'question'>,
	args: Awaited<ReturnType<typeof fixture>>['args']
) {
	const question = (await t.run((ctx) => ctx.db.get(questionId)))!;
	return {
		questionId,
		moduleId: args.moduleId,
		type: args.type,
		stem: args.stem,
		options: question.options,
		correctAnswers: question.correctAnswers,
		rationale: args.rationale,
		status: args.status
	};
}

test('manual sources cite several documents, canonicalized, editable and removable', async () => {
	const { t, owner, args, source, second } = await fixture();
	const plainId = await owner.mutation(api.questions.write.insertQuestion, args);
	expect((await t.run((ctx) => ctx.db.get(plainId)))?.metadata).toEqual({});

	const questionId = await owner.mutation(api.questions.write.insertQuestion, {
		...args,
		sources: [source, second, { ...source, sourcePageNumbers: [5] }]
	});
	let question = (await t.run((ctx) => ctx.db.get(questionId)))!;
	expect(question.metadata.generation).toBeUndefined();
	expect(question.metadata.sources).toEqual([
		{ ...source, sourcePageNumbers: [1, 3, 5], sourceTitle: 'Lecture notes' },
		{ ...second, sourceTitle: 'Atlas' }
	]);

	const update = await updateArgs(t, questionId, args);
	await owner.mutation(api.questions.write.updateQuestion, update);
	expect((await t.run((ctx) => ctx.db.get(questionId)))?.metadata.sources).toEqual(
		question.metadata.sources
	);

	await owner.mutation(api.questions.write.updateQuestion, { ...update, sources: [second] });
	question = (await t.run((ctx) => ctx.db.get(questionId)))!;
	expect(question.metadata.sources?.map((s) => s.sourceDocumentId)).toEqual([
		second.sourceDocumentId
	]);

	await owner.mutation(api.questions.write.updateQuestion, { ...update, sources: [] });
	expect((await t.run((ctx) => ctx.db.get(questionId)))?.metadata.sources).toBeUndefined();
});

test('legacy single-source clients still save', async () => {
	const { t, owner, args, source } = await fixture();
	const questionId = await owner.mutation(api.questions.write.insertQuestion, {
		...args,
		source
	});
	let question = (await t.run((ctx) => ctx.db.get(questionId)))!;
	expect(question.metadata.source).toBeUndefined();
	expect(question.metadata.sources).toEqual([
		{ ...source, sourcePageNumbers: [1, 3], sourceTitle: 'Lecture notes' }
	]);
	const update = await updateArgs(t, questionId, args);
	await owner.mutation(api.questions.write.updateQuestion, { ...update, source: null });
	question = (await t.run((ctx) => ctx.db.get(questionId)))!;
	expect(question.metadata.sources).toBeUndefined();
});

test('a curator list replaces the AI citation but keeps its quotes; null restores it', async () => {
	const { t, ids, owner, args, second } = await fixture();
	const questionId = await owner.mutation(api.questions.write.insertQuestion, args);
	const citation = (page: number) => ({
		citationId: `c${page}`,
		pageNumber: page,
		noteFile: 'Lecture notes.pdf',
		chunkTitle: 'Chunk',
		quote: `Quote ${page}`,
		chunkIndex: 0
	});
	await t.run(async (ctx) => {
		const question = (await ctx.db.get(questionId))!;
		await ctx.db.patch(questionId, {
			aiGenerated: true,
			metadata: {
				...question.metadata,
				generation: {
					model: 'm',
					focus: 'f',
					customPromptUsed: false,
					sourceDocumentId: ids.documentId,
					sourcePageNumbers: [2, 4],
					sourceCitations: [citation(2), citation(4)]
				}
			}
		});
	});
	const ai = { sourceDocumentId: ids.documentId, sourcePageNumbers: [4], sourceTitle: '' };
	// AI questions reject rationales that name option letters.
	const update = {
		...(await updateArgs(t, questionId, args)),
		rationale: 'Ciliary contraction opens the meshwork.'
	};

	await owner.mutation(api.questions.write.updateQuestion, { ...update, sources: [ai, second] });
	let question = (await t.run((ctx) => ctx.db.get(questionId)))!;
	const cited = citedSources(question.metadata);
	expect(cited.map((s) => [s.sourceTitle, s.sourcePageNumbers])).toEqual([
		['Lecture notes', [4]],
		['Atlas', [12]]
	]);
	expect(cited[0].sourceCitations.map((c) => c.quote)).toEqual(['Quote 4']);

	await owner.mutation(api.questions.write.updateQuestion, { ...update, sources: [] });
	question = (await t.run((ctx) => ctx.db.get(questionId)))!;
	expect(question.metadata.sources).toEqual([]);
	expect(citedSources(question.metadata)).toEqual([]);

	await owner.mutation(api.questions.write.updateQuestion, { ...update, sources: null });
	question = (await t.run((ctx) => ctx.db.get(questionId)))!;
	expect(citedSources(question.metadata).map((s) => s.sourcePageNumbers)).toEqual([[2, 4]]);
});

test('invalid pages, too many documents and foreign documents are rejected atomically', async () => {
	const { t, ids, owner, args, source, second } = await fixture();
	for (const pages of [[], [0], [11], [1.5]]) {
		await expect(
			owner.mutation(api.questions.write.insertQuestion, {
				...args,
				sources: [second, { ...source, sourcePageNumbers: pages }]
			})
		).rejects.toThrow('valid pages from Lecture notes');
	}
	const many = await t.run(async (ctx) => {
		const extra: Id<'contentLib'>[] = [];
		for (let i = 0; i < 8; i++)
			extra.push(
				await ctx.db.insert('contentLib', {
					title: `Doc ${i}`,
					updatedAt: 1,
					cohortId: ids.cohortId,
					metadata: indexed(5)
				})
			);
		return extra;
	});
	await expect(
		owner.mutation(api.questions.write.insertQuestion, {
			...args,
			sources: [
				source,
				...many.map((id) => ({ ...second, sourceDocumentId: id, sourcePageNumbers: [1] }))
			]
		})
	).rejects.toThrow('at most 8');
	await t.run(async (ctx) => {
		const cohort = (await ctx.db.get(ids.cohortId))!;
		const { _id, _creationTime, ...fields } = cohort;
		void _id;
		void _creationTime;
		const otherId = await ctx.db.insert('cohort', { ...fields, name: 'Other cohort' });
		await ctx.db.patch(second.sourceDocumentId, { cohortId: otherId });
	});
	await expect(
		owner.mutation(api.questions.write.insertQuestion, { ...args, sources: [source, second] })
	).rejects.toThrow('another cohort');
	await t.run((ctx) => ctx.db.patch(ids.documentId, { deletedAt: 1 }));
	await expect(
		owner.mutation(api.questions.write.insertQuestion, { ...args, sources: [source] })
	).rejects.toThrow('unavailable');
	expect(await t.run((ctx) => ctx.db.query('question').collect())).toHaveLength(0);
});

test('test attempts snapshot every cited document', async () => {
	const { t, ids, owner, args, source, second } = await fixture();
	await owner.mutation(api.questions.write.insertQuestion, { ...args, sources: [source, second] });
	const classId = await t.run(async (ctx) => (await ctx.db.get(ids.moduleId))!.classId);
	await owner.mutation(api.tests.builder.createCustomQuizAttempt, {
		classId,
		moduleIds: [ids.moduleId],
		questionCount: 1,
		sourceFilter: 'all',
		shuffleQuestions: false,
		shuffleOptions: false,
		passThresholdPct: 70
	});
	const items = await t.run((ctx) => ctx.db.query('quizAttemptItems').collect());
	expect(items).toHaveLength(1);
	expect(
		citedSources(items[0].questionSnapshot).map((s) => [s.sourceTitle, s.sourcePageNumbers])
	).toEqual([
		['Lecture notes', [1, 3]],
		['Atlas', [12]]
	]);
});

test('agent CLI tools add and replace citations', async () => {
	const { t, ids, owner, args, source, secondDocumentId } = await fixture();
	const questionId = await owner.mutation(api.questions.write.insertQuestion, {
		...args,
		sources: [source]
	});
	const documents = await t.query(internal.questions.sourceTools.listSourceDocuments, {
		moduleId: ids.moduleId
	});
	expect(documents.map((doc) => doc.title).sort()).toEqual(['Atlas', 'Lecture notes']);

	await t.mutation(internal.questions.sourceTools.citeQuestionSources, {
		questionId,
		sources: [
			{ documentId: secondDocumentId, pages: [30, 2] },
			{ documentId: ids.documentId, pages: [7] }
		]
	});
	let cited = await t.query(internal.questions.sourceTools.getQuestionSources, { questionId });
	expect(cited.map((s) => [s.title, s.pages])).toEqual([
		['Lecture notes', [1, 3, 7]],
		['Atlas', [2, 30]]
	]);

	await t.mutation(internal.questions.sourceTools.citeQuestionSources, {
		questionId,
		sources: [{ documentId: secondDocumentId, pages: [5] }],
		mode: 'replace'
	});
	cited = await t.query(internal.questions.sourceTools.getQuestionSources, { questionId });
	expect(cited.map((s) => [s.title, s.pages])).toEqual([['Atlas', [5]]]);

	await expect(
		t.mutation(internal.questions.sourceTools.citeQuestionSources, {
			questionId,
			sources: [{ documentId: secondDocumentId, pages: [41] }]
		})
	).rejects.toThrow('valid pages from Atlas');
});

test('Studio follows a manual citation across modules, updates, duplicates, replacement and removal', async () => {
	const { t, ids, owner, args, source, second, secondDocumentId } = await fixture();
	const moduleId = await t.run(async (ctx) => {
		const module = (await ctx.db.get(ids.moduleId))!;
		return ctx.db.insert('module', {
			classId: module.classId,
			cohortId: ids.cohortId,
			metadata: {},
			title: 'Sibling',
			updatedAt: 2,
			status: 'draft',
			description: 'Another module',
			order: 1
		});
	});
	const read = (documentId: Id<'contentLib'>) =>
		owner.query(api.questionStudio.preflight.getCoverage, { moduleId, documentId });
	const questionId = await owner.mutation(api.questions.write.insertQuestion, {
		...args,
		sources: [source, second]
	});
	expect(await read(ids.documentId)).toMatchObject({
		moduleCount: 0,
		relatedCount: 1,
		pages: [
			{ page: 1, saved: 1 },
			{ page: 3, saved: 1 }
		]
	});
	expect(await read(secondDocumentId)).toMatchObject({
		relatedCount: 1,
		pages: [{ page: 12, saved: 1 }]
	});
	const copy = await owner.mutation(api.questions.duplicate.duplicateQuestion, { questionId });
	expect((await read(ids.documentId)).relatedCount).toBe(2);
	await owner.mutation(api.questions.write.updateQuestion, {
		...(await updateArgs(t, questionId, args)),
		sources: [second]
	});
	expect((await read(ids.documentId)).relatedCount).toBe(1);
	await t.mutation(internal.questions.sourceTools.citeQuestionSources, {
		questionId,
		mode: 'replace',
		sources: [{ documentId: ids.documentId, pages: [5] }]
	});
	expect((await read(ids.documentId)).pages.map((r) => r.page)).toEqual([1, 3, 5]);
	expect((await read(secondDocumentId)).relatedCount).toBe(1);
	await owner.mutation(api.questions.write.deleteQuestion, {
		questionId: copy,
		moduleId: ids.moduleId
	});
	expect((await read(secondDocumentId)).relatedCount).toBe(0);
	await t.mutation(internal.questions.sourceTools.citeQuestionSources, {
		questionId,
		mode: 'replace',
		sources: []
	});
	expect(await t.run((ctx) => ctx.db.query('questionDocumentLinks').take(1))).toHaveLength(0);
});

test('manual source backfill is idempotent, includes legacy data, and never doubles an AI citation', async () => {
	const { t, owner, args, source, second } = await fixture();
	const questionId = await owner.mutation(api.questions.write.insertQuestion, args);
	await t.run((ctx) => ctx.db.patch(questionId, { metadata: { source } }));
	const migrate = () =>
		t.mutation(internal.migrations.questions.backfillManualSourceLinks, {
			continueAutomatically: false
		});
	expect(await migrate()).toMatchObject({ updated: 1, done: true });
	expect(await migrate()).toMatchObject({ updated: 0, done: true });
	await t.run((ctx) =>
		ctx.db.patch(questionId, {
			metadata: {
				sources: [source, second],
				generation: {
					model: 'test',
					focus: '',
					customPromptUsed: false,
					sourceDocumentId: source.sourceDocumentId,
					sourcePageNumbers: [1]
				}
			}
		})
	);
	expect(await migrate()).toMatchObject({ updated: 1 });
	expect(await migrate()).toMatchObject({ updated: 0 });
	const links = await t.run((ctx) =>
		ctx.db
			.query('questionDocumentLinks')
			.withIndex('by_question', (q) => q.eq('questionId', questionId))
			.take(3)
	);
	expect(links).toHaveLength(2);
});
