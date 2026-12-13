import { expect, test } from 'vitest';
import { api, internal } from '../src/convex/_generated/api';
import type { Id } from '../src/convex/_generated/dataModel';
import { setup } from './questionStudio.fixtures';

const { production } = internal.questionStudio;
const { jobs, preflight } = api.questionStudio;
const objective = {
	type: 'learn' as const,
	title: 'Prism',
	objective: 'Identify the prism power required for the given displacement and distance',
	pages: [1]
};

async function fixture() {
	const { t, ids, owner } = await setup();
	const destination = { documentId: ids.documentId, moduleId: ids.moduleId };
	async function launch() {
		const jobId = await owner.mutation(jobs.createGenerationJob, {
			...destination,
			requestedCount: 1,
			counts: { learn: 1, clinical: 0, criticalThinking: 0 },
			sourceMode: 'pages',
			selectedPageNumbers: [1],
			sourceIndexedAt: 1
		});
		await t.run((ctx) =>
			ctx.db.patch(jobId, {
				status: 'running',
				production: {
					workflowId: 'test',
					round: 0,
					attempted: 0,
					withheld: 0,
					budgetUsd: 1,
					reservedUsd: 0,
					reserve: [],
					reasons: []
				}
			})
		);
		return jobId;
	}
	return { t, ids, owner, destination, launch };
}

test('competing planners see a single reservation before the first writer starts', async () => {
	const { t, owner, destination, launch } = await fixture();
	const first = await launch(),
		second = await launch();
	const reserve = (jobId: Id<'questionStudioJobs'>) =>
		t.mutation(production.reserveIdeas, { jobId, objectives: [objective] });
	const pair = await Promise.all([reserve(first), reserve(second)]);
	expect(pair.filter((r) => r?.busy)).toHaveLength(1);
	expect(pair.find((r) => r?.busy)?.avoid).toContain(objective.objective);
	const read = () => owner.query(preflight.getCoverage, destination);
	expect(await read()).toMatchObject({ assigned: 1, pages: [{ page: 1, active: true }] });
	const winner = pair[0]?.busy ? second : first;
	const other = winner === first ? second : first;
	await owner.mutation(jobs.clearCurrentGenerationJob, { jobId: winner });
	expect((await read()).assigned).toBe(0);
	expect(await reserve(winner)).toBeNull();
	expect(await reserve(other)).toMatchObject({ busy: false });
	await t.mutation(production.installPlan, { jobId: other, objectives: [objective], warnings: [] });
	expect((await read()).assigned).toBe(1);
	expect(await reserve(other)).toBeNull();
	await t.mutation(production.nextWave, { jobId: other });
	expect((await read()).assigned).toBe(1);
});

test('comparisons follow open drafts, use stored answer text and exclude skipped rows and the reference draft', async () => {
	const { t, owner, ids, launch } = await fixture();
	const first = await launch(),
		other = await launch();
	for (const jobId of [first, other]) {
		await t.run(async (ctx) => {
			await ctx.db.patch(jobId, { status: 'ready', candidateCount: 1 });
			await ctx.db.insert('questionStudioJobCandidates', {
				jobId,
				index: 0,
				createdAt: 1,
				cohortId: ids.cohortId,
				candidate: {
					type: 'multiple_choice',
					stem: 'How many prism diopters?',
					options: ['1', '2', '3', '4'],
					correctAnswers: ['2'],
					rationale: 'Apply the displacement rule.',
					questionType: 'learn',
					topicId: 'prism',
					topicTitle: 'Prism',
					sourcePageNumbers: [1],
					similarQuestionIds: [],
					duplicateRisk: 'medium',
					metadata: { jobId, model: 'test', sourceDocumentId: ids.documentId }
				}
			});
		});
	}
	const read = () => owner.query(preflight.compareCandidate, { jobId: first, candidateIndex: 0 });
	expect(await read()).toMatchObject([
		{ origin: 'Other open run', risk: 'high', answer: '2', pages: [1] }
	]);
	await t.run((ctx) => ctx.db.patch(other, { skippedCandidateIndexes: [0] }));
	expect(await read()).toEqual([]);
	await t.run((ctx) =>
		ctx.db.insert('question', {
			moduleId: ids.moduleId,
			type: 'multiple_choice',
			options: [
				{ id: 'yes', text: 'Two' },
				{ id: 'no', text: 'Three' }
			],
			stem: '<p>How many prism diopters?</p>',
			correctAnswers: ['yes'],
			status: 'published',
			order: 0,
			updatedAt: 1,
			metadata: {},
			aiGenerated: false
		})
	);
	expect(await read()).toMatchObject([
		{
			origin: 'Published',
			stem: 'How many prism diopters?',
			risk: 'high',
			answer: 'Two',
			pages: []
		}
	]);
	await expect(
		owner.query(preflight.compareCandidate, { jobId: first, candidateIndex: -1 })
	).rejects.toThrow('Question not found');
	await owner.mutation(jobs.clearCurrentGenerationJob, { jobId: first });
	await expect(read()).rejects.toThrow('unavailable');
});
