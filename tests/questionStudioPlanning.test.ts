import { test, expect } from 'bun:test';
import { linkedDecision, planChains } from '../src/convex/questionStudio/chains';
import { revisit } from '../src/convex/questionStudio/revisit';
import {
	appendWave,
	draftTargets,
	attemptLimit,
	selectWave
} from '../src/convex/questionStudio/coverage';
import { indexStatements, planPaths, tracePath } from '../src/convex/questionStudio/paths';
import type { QualityCaller } from '../src/convex/questionStudio/quality';

const pages = [
	{
		pageNumber: 3,
		text: 'Thin lens powers in contact add.\n[Image]\nA convex lens has positive power.'
	},
	{ pageNumber: 4, text: 'Source outside the selected critical thinking scope.' },
	{
		pageNumber: 7,
		text: 'Focal length is the reciprocal of the power.\nPower is measured in diopters.'
	}
];
const link = {
	topic: 'Combined powers',
	first: { page: 3, quote: 'powers in contact add' },
	second: { page: 7, quote: 'Focal length is the reciprocal of the power.' },
	task: 'Combine two lens powers and infer the focal distance.',
	finalists: ['0.5 meters', '2 meters'],
	decides: 'Find the reciprocal of the signed power in diopters.'
};
const path = {
	start: 1,
	end: 3,
	additional: [4],
	given: 'Two thin lenses in contact, +3 D and −1 D',
	intermediate: 'combined power',
	ask: 'Where is the focus?',
	key: '0.50 m',
	rival: '0.25 m'
};
const counts = { learn: 0, clinical: 0, criticalThinking: 3 };
const topics = [
	{
		topicId: 'prism',
		title: 'Optics',
		summary: 'Test',
		pageNumbers: [3, 7],
		learningObjectives: ['Find a focal length'],
		keyTerms: [],
		estimatedQuestionCapacity: 3,
		suggestedTypes: ['criticalThinking' as const]
	}
];

test('both discoveries require independently traceable premises in the permitted material', async () => {
	const input = { pages, counts, avoid: [], topics };
	const call: QualityCaller = async (r) => {
		expect(r.prompt).not.toContain('Source outside');
		return {
			object: { paths: [path], pairs: [link] },
			latencyMs: 0,
			inputTokens: 1,
			outputTokens: 1,
			reasoningTokens: 0,
			finishReason: 'end_turn'
		};
	};
	for (const planner of [planChains, planPaths]) {
		const ideas = await planner(input, call);
		expect(ideas).toHaveLength(1);
		expect(ideas[0].type).toBe('criticalThinking');
		expect(ideas[0].pages).toEqual([3, 7]);
		expect(await planner({ ...input, counts: { ...counts, criticalThinking: 0 } }, call)).toEqual(
			[]
		);
		expect(
			await planner(input, async () => {
				throw Error('offline');
			})
		).toEqual([]);
	}
});

test('a second quote has to add information and the finalists must differ', () => {
	const byPage = new Map(pages.map((p) => [p.pageNumber, p.text]));
	expect(linkedDecision(link, byPage)?.title).toBe('Combined powers');
	for (const change of [
		{ second: link.first },
		{ first: { ...link.first, page: 4 } },
		{ second: { page: 7, quote: 'Power is the reciprocal of distance in inches' } },
		{ finalists: ['A', 'a'] },
		{ finalists: ['A'] }
	])
		expect(linkedDecision({ ...link, ...change }, byPage)).toBeUndefined();
});

test('line pointers cannot escape the reading or make the intermediate the answer', () => {
	const lines = indexStatements(pages.filter((p) => p.pageNumber !== 4));
	expect(lines).toHaveLength(4);
	expect(tracePath(path, lines)?.pages).toEqual([3, 7]);
	for (const change of [
		{ start: 0 },
		{ end: 5 },
		{ additional: [99] },
		{ start: 3 },
		{ key: 'Combined power' },
		{ given: 'Combined power of 2 diopters' },
		{ key: path.rival },
		{ ask: ' ' }
	])
		expect(tracePath({ ...path, ...change }, lines)).toBeUndefined();
});

test('spares favor genuinely harder slots, respect remaining capacity and never add a type', () => {
	const target = draftTargets({ ...counts, learn: 3 }, 0);
	expect(target.criticalThinking).toBeGreaterThan(target.learn);
	expect(target.clinical).toBe(0);
	expect(draftTargets({ ...counts, criticalThinking: 1 }, 2)).toEqual({
		...counts,
		criticalThinking: 6
	});
	const goal = { ...counts, criticalThinking: 60 };
	const pool = Array.from({ length: 200 }, (_, i) => ({
		type: 'criticalThinking' as const,
		objective: 'Decision ' + i,
		title: 'Focus',
		pages: [i + 1]
	}));
	const remaining = attemptLimit(60) - 219;
	const result = selectWave(pool, draftTargets(goal, 3), remaining, []);
	expect(result.selected).toHaveLength(remaining);
	expect(result.spare).toHaveLength(pool.length - remaining);
});

test('late reads resample underused sections only in the missing type and never repeat a window', () => {
	const source = Array.from({ length: 50 }, (_, i) => i + 1);
	const scope = { learn: [55, 56], clinical: [], criticalThinking: source };
	const plan = appendWave(undefined, [], 1);
	const ideas = revisit(counts, scope, source.slice(0, 25), plan, 3);
	expect(ideas.length).toBeGreaterThanOrEqual(3);
	expect(
		ideas.every(
			(o) => o.type === 'criticalThinking' && o.section && o.pages.every((n) => source.includes(n))
		)
	).toBe(true);
	expect(ideas[0].pages[0]).toBeGreaterThanOrEqual(26);
	const prior = appendWave(plan, ideas, 4);
	const more = revisit(counts, scope, source.slice(0, 25), prior, 3);
	expect(more.every((o) => !ideas.some((i) => i.pages.join() === o.pages.join()))).toBe(true);
	expect(revisit(counts, scope, source, prior, 5)).toEqual([]);
	expect(revisit({ ...counts, criticalThinking: 0 }, scope, [], prior, 5)).toEqual([]);
});

test('misses shift a refill toward the harder type without changing the requested mix', () => {
	const goal = { learn: 11, clinical: 0, criticalThinking: 7 };
	const attempted = Array.from({ length: 10 }, (_, i) => ({
		title: 'Topic ' + i,
		type: 'criticalThinking' as const,
		objective: 'Independent relationship ' + i,
		pages: [i + 1, i + 2]
	}));
	const plan = appendWave(
		undefined,
		[...attempted, ...attempted.map((o) => ({ ...o, type: 'learn' as const }))],
		1
	);
	const chains = plan.workerBatches.filter((b) => b.questionType === 'criticalThinking');
	expect(chains.map((b) => b.plannedCount)).toEqual([2, 2, 2, 2, 2]);
	const targets = draftTargets({ learn: 6, clinical: 0, criticalThinking: 6 }, 1, {
		requested: goal,
		plan
	});
	expect(targets.criticalThinking).toBeGreaterThan(targets.learn);
	expect(targets.clinical).toBe(0);
	expect(goal).toEqual({ learn: 11, clinical: 0, criticalThinking: 7 });
});
