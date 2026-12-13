import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import workflow from '@convex-dev/workflow/test';
import { api, internal } from '../src/convex/_generated/api';
import { SOL, TERRA } from '../src/convex/aiModels';
import { HARNESS_VERSION, PREVIOUS_VERSION } from '../src/convex/questionStudio/version';
import { runBudget, runQuote } from '../src/convex/questionStudio/questionTypes';
import { solverChoices } from '../src/convex/questionStudio/solution';
import { citedSources } from '../src/lib/utils/questionSources';
import { setup } from './questionStudio.fixtures';

const lesson = [
	'Power is the reciprocal of focal length in meters. A positive lens has positive focal length. A negative lens has negative focal length. Power is measured in diopters. Keep the sign when taking the reciprocal.',
	'A prism diopter displaces a target 1 cm at 1 m. Displacement is proportional to distance. In this exercise the measured separation in centimeters divided by the viewing distance in meters gives the number of prism diopters.'
].join('\n');
vi.mock('../src/convex/questionStudio/sourceRetrieval', async (importOriginal) => ({
	...(await importOriginal<typeof import('../src/convex/questionStudio/sourceRetrieval')>()),
	loadMarkdownPages: async () => [
		{ pageNumber: 1, text: lesson },
		{ pageNumber: 2, text: 'Private outside reading that should never be sent.' }
	]
}));
beforeEach(() => {
	vi.useFakeTimers();
	vi.stubEnv('ANTHROPIC_API_KEY', 'unused');
	vi.stubEnv('OPENAI_API_KEY', 'dummy-no-network');
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
});

const { workers, production, reconcile, finalReview, jobs } = internal.questionStudio;
const studio = api.questionStudio;
async function fixture() {
	const { t, ids, owner } = await setup();
	workflow.register(t, 'studioWorkflow');
	await t.run((ctx) =>
		ctx.db.patch(ids.documentId, {
			metadata: {
				indexedAt: 1,
				ingestionStatus: 'indexed',
				storageProvider: 'r2',
				ragEntryId: 'fixture',
				pageCount: 2
			}
		})
	);
	const source = { moduleId: ids.moduleId, documentId: ids.documentId };
	const launch = (quote = runQuote(2)) =>
		owner.mutation(studio.jobs.createGenerationJob, {
			...source,
			quote,
			requestedCount: 2,
			counts: { learn: 1, clinical: 1, criticalThinking: 0 },
			sourceMode: 'pages',
			selectedPageNumbers: [1],
			sourceIndexedAt: 1,
			launch: { topics: [] }
		});
	return { t, owner, source, launch };
}
async function prepared() {
	const f = await fixture();
	const jobId = await f.launch(),
		args = { jobId, clerkUserId: 'owner' };
	const get = async () => (await f.owner.query(studio.jobs.getGenerationJob, { jobId }))!;
	await f.t.action(workers.prepare, args);
	expect(await f.t.mutation(production.nextWave, { jobId })).toEqual([0]);
	const plan = (await get()).plan!;
	expect(plan.workerBatches[0].questionType).toBeUndefined();
	expect(plan.topicAllocations.map((a) => a.questionType).sort()).toEqual(['clinical', 'learn']);
	return { ...f, jobId, get, args, plan };
}
const prism = {
	stem: 'A patient sees two targets separated by 6 cm at a test distance of 3 m. What prism power corresponds to this displacement?',
	options: ['1 Δ', '2 Δ', '3 Δ', '6 Δ'],
	answerIndex: 1,
	topicTitle: 'Prism power',
	decision: 'Divide separation by test distance to find the required prism power.',
	rationale:
		'Divide the six centimeters of displacement by the three-meter test distance to obtain two prism diopters. Six prism diopters would fit the same separation at one meter.',
	anchor: 'Displacement is proportional to distance'
};
const lens = {
	stem: 'Which focal length corresponds to a +4.00 D lens?',
	options: ['+0.50 m', '+0.25 m', '−0.25 m', '−0.50 m'],
	answerIndex: 1,
	topicTitle: 'Focal length',
	decision: 'Take the signed reciprocal of lens power to obtain focal length in meters.',
	rationale:
		'Four diopters corresponds to a focal length of one quarter meter. The positive power gives a positive focal length, excluding the negative quarter meter.',
	anchor: 'Power is the reciprocal of focal length in meters'
};
type Slot = { slotId: string; type: string };
function installProvider() {
	const stages: string[] = [];
	const questions = new Map<string, typeof prism>();
	vi.stubGlobal(
		'fetch',
		vi.fn(async (url: string, init: RequestInit) => {
			const body = JSON.parse(String(init.body));
			expect(url).toBe('https://api.openai.com/v1/chat/completions');
			const stage = body.response_format.json_schema.name.slice('studio_'.length);
			stages.push(stage);
			expect(body.model).toBe(stage === 'audit' || stage === 'coverage' ? TERRA : SOL);
			const raw = body.messages[1].content;
			expect(raw).not.toContain('Private outside reading');
			const input = JSON.parse(raw);
			const option = (id: string) => {
				const q = questions.get(id)!;
				return solverChoices(q).find((o) => o.text === q.options[q.answerIndex])!.id;
			};
			let content;
			if (stage === 'draft') {
				const drafts = input.assignments.map(({ slotId, type }: Slot) => {
					const question = type === 'clinical' ? prism : lens;
					questions.set(slotId, question);
					return { slotId, ...question, evidence: [{ citationId: 'p1c0' }] };
				});
				content = { questions: drafts, abstentions: [] };
			} else if (stage === 'audit') {
				expect(raw).not.toContain('answerIndex');
				expect(raw).not.toContain(lens.rationale);
				content = {
					answers: input.map(({ slotId }: Slot) => ({
						slotId,
						defensible: [option(slotId)],
						support: 'deduction',
						anchor: questions.get(slotId)!.anchor
					}))
				};
			} else if (stage === 'grounding') {
				content = {
					reviews: input.map(({ slotId, type }: Slot) => ({
						slotId,
						issue: 'none',
						observation: type === 'clinical' ? 'separated by 6 cm' : '',
						priority: 'core',
						reason: '',
						revision: ''
					}))
				};
			} else if (stage === 'coverage') content = { repeats: [] };
			else if (stage === 'review')
				content = {
					checks: input.map(({ id }: { id: string }) => ({
						id,
						decisiveFact: questions.get(id)!.anchor,
						answers: [option(id)],
						issue: 'none',
						reason: '',
						replacement: ''
					}))
				};
			else throw Error('Unexpected provider call');
			return Response.json({
				model: body.model,
				service_tier: 'default',
				usage: {
					prompt_tokens: 400,
					completion_tokens: 150,
					prompt_tokens_details: { cached_tokens: 100, cache_write_tokens: 200 }
				},
				choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(content) } }]
			});
		})
	);
	return stages;
}

test('a mixed reading is billed once per stage, survives replay, and retains exact evidence on private save', async () => {
	const stages = installProvider();
	const { t, owner, jobId, args, source, get } = await prepared();
	await t.action(workers.generateCandidateWorker, { ...args, workerIndex: 0 });
	await t.action(workers.generateCandidateWorker, { ...args, workerIndex: 0 });
	const drafted = await get();
	expect(drafted.production?.reasons).toEqual([]);
	expect(drafted.candidates).toHaveLength(2);
	await t.action(reconcile.reviewWave, args);
	expect(await t.mutation(production.nextWave, { jobId, finalCheck: true })).toEqual([]);
	await t.action(finalReview.check, args);
	const ready = await get();
	expect(ready.status).toBe('ready');
	expect(ready.production).toMatchObject({
		harnessVersion: HARNESS_VERSION,
		budgetUsd: runBudget(2),
		editorial: { checked: 2, flaggedIndexes: [] }
	});
	expect(ready.production?.reservedUsd).toBeCloseTo(0);
	expect(stages.sort()).toEqual(['audit', 'coverage', 'draft', 'grounding', 'review']);
	expect(ready.usage).toMatchObject({ calls: 5, costKnownCalls: 5, failedCalls: 0 });
	expect(ready.usage?.costUsd).toBeGreaterThan(0);
	expect(await owner.query(studio.jobs.getGenerationJobReviews, { jobId })).toHaveLength(2);
	const saved = await owner.mutation(studio.saving.saveSelectedCandidates, {
		...source,
		jobId,
		candidateIndexes: [0],
		status: 'draft'
	});
	const question = await t.run((ctx) => ctx.db.get(saved.insertedIds[0]));
	expect(question?.status).toBe('draft');
	const [citation] = citedSources(question?.metadata);
	expect(citation.sourceDocumentId).toBe(source.documentId);
	expect(citation.sourcePageNumbers).toEqual([1]);
	expect(lesson).toContain(citation.sourceCitations[0].quote);
});

test('production validates each assignment in a mixed section and ignores cross-version work', async () => {
	const stages = installProvider();
	const { t, jobId, plan, get, source } = await prepared();
	expect(await t.mutation(jobs.claimWorker, { jobId, workerIndex: 0 })).toBeTruthy();
	const item = {
		stem: lens.stem,
		type: 'multiple_choice' as const,
		options: lens.options,
		correctAnswers: [lens.options[1]],
		rationale: lens.rationale,
		questionType: 'learn' as const,
		topicId: plan.topicAllocations.find((a) => a.questionType === 'learn')!.topicId,
		topicTitle: lens.topicTitle,
		objective: lens.decision,
		sourcePageNumbers: [1],
		sourceCitations: [
			{
				citationId: 'p1c0',
				pageNumber: 1,
				noteFile: 'lesson',
				chunkTitle: 'Optics',
				chunkIndex: 0,
				quote: lesson,
				anchor: lens.anchor
			}
		],
		duplicateRisk: 'low' as const,
		similarQuestionIds: [],
		metadata: {
			jobId,
			sourceDocumentId: source.documentId,
			model: SOL,
			harnessVersion: HARNESS_VERSION,
			reviewMode: 'independent' as const
		}
	};
	await t.mutation(production.commitBatch, {
		jobId,
		workerIndex: 0,
		candidates: [
			{ ...item, metadata: { ...item.metadata, harnessVersion: PREVIOUS_VERSION } },
			{ ...item, questionType: 'clinical' },
			{
				...item,
				sourcePageNumbers: [1, 2],
				sourceCitations: [...item.sourceCitations, { ...item.sourceCitations[0], pageNumber: 2 }]
			},
			item,
			{ ...item, stem: prism.stem }
		],
		failed: false,
		reasons: []
	});
	const after = await get();
	expect(after.candidates).toHaveLength(1);
	expect(after.candidates[0]).toMatchObject({
		stem: item.stem,
		questionType: 'learn',
		sourcePageNumbers: [1],
		metadata: item.metadata
	});
	expect(after.production?.reasons.join(' ')).toMatch(/assignment or evidence/i);
	expect(stages).toEqual([]);
});

test('a stale price or version stops the launch before any spend', async () => {
	const { owner, launch } = await fixture();
	await expect(launch({ ...runQuote(2), budgetUsd: 0.2 })).rejects.toThrow(/budget changed/);
	await expect(launch({ ...runQuote(2), budgetUsd: NaN })).rejects.toThrow(/budget changed/);
	await expect(launch({ ...runQuote(2), version: PREVIOUS_VERSION })).rejects.toThrow(
		/budget changed/
	);
	expect(await owner.query(studio.jobs.listOpenRuns, {})).toHaveLength(0);
});

test('an absent OpenAI key prevents a launch even with Claude configured', async () => {
	vi.stubEnv('OPENAI_API_KEY', '');
	const { owner, launch } = await fixture();
	await expect(launch()).rejects.toThrow(/OPENAI_API_KEY/);
	expect(await owner.query(studio.jobs.listOpenRuns, {})).toHaveLength(0);
});

test('a provider spending limit stops retries and never switches providers', async () => {
	const provider = vi.fn(async () =>
		Response.json({ error: { code: 'insufficient_quota' } }, { status: 429 })
	);
	vi.stubGlobal('fetch', provider);
	const { t, jobId, args, get } = await prepared();
	await t.action(workers.generateCandidateWorker, { ...args, workerIndex: 0 });
	expect((await get()).production?.stopReason).toBe('provider');
	expect(await t.mutation(production.nextWave, { jobId })).toEqual([]);
	const result = await get();
	expect(provider).toHaveBeenCalledTimes(1);
	expect(result.status).toBe('failed');
	expect(result.candidates).toHaveLength(0);
	expect(result.usage?.failedCalls).toBe(1);
});

test('a partial final read requires explicit confirmation, while private draft saves stay available', async () => {
	installProvider();
	const { t, owner, jobId, args, source, get } = await prepared();
	await t.action(workers.generateCandidateWorker, { ...args, workerIndex: 0 });
	await t.action(reconcile.reviewWave, args);
	await t.mutation(production.nextWave, { jobId, finalCheck: true });
	const [first] = (await get()).candidates;
	await t.mutation(finalReview.complete, { jobId, results: [{ id: first.topicId }] });
	const published = {
		jobId,
		...source,
		status: 'published' as const,
		candidateIndexes: [1],
		expectedRevisions: [0]
	};
	await expect(owner.mutation(studio.saving.saveSelectedCandidates, published)).rejects.toThrow(
		/flagged questions/
	);
	expect(
		(await owner.mutation(studio.saving.saveSelectedCandidates, { ...published, status: 'draft' }))
			.insertedCount
	).toBe(1);
});

test('coverage and launch agree when all module slots are occupied', async () => {
	vi.stubGlobal('fetch', vi.fn());
	const { t, owner, source, launch } = await fixture();
	const jobId = await launch();
	await t.run(async (ctx) => {
		const { _id, _creationTime, ...job } = (await ctx.db.get(jobId))!;
		for (let i = 1; i < 8; i++)
			await ctx.db.insert('questionStudioJobs', { ...job, createdAt: job.createdAt + i });
	});
	const warning = (await owner.query(studio.preflight.getCoverage, source)).launchWarning;
	expect(warning).toContain('8 open runs');
	await expect(launch()).rejects.toThrow(warning!);
	expect(fetch).not.toHaveBeenCalled();
});
