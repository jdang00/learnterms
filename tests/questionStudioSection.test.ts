import { describe, expect, test } from 'bun:test';
import { readingWeights, refillSections } from '../src/convex/questionStudio/refill';
import { appendWave, emptyCounts } from '../src/convex/questionStudio/coverage';
import {
	sectionPlan,
	sectionTargets,
	SECTION_SIZE
} from '../src/convex/questionStudio/sectionPlan';
import { authorSection, sectionRequest } from '../src/convex/questionStudio/sectionAuthor';
import {
	evidenceForObjective,
	type QualitySlot,
	type QualityCaller
} from '../src/convex/questionStudio/quality';
import { matchSolution, matchReview } from '../src/convex/questionStudio/parallelReview';
import { solverChoices } from '../src/convex/questionStudio/solution';
import type { TopicMapItem } from '../src/convex/questionStudio/shared';

const passage =
	'A prism diopter displaces the target 1 cm at 1 m. Displacement is proportional to distance.';
const pages = [
	{ pageNumber: 1, text: passage },
	{ pageNumber: 2, text: '![](figure.png)' },
	{ pageNumber: 3, text: 'A separate section on optical testing.' }
];
const counts = { learn: 38, clinical: 14, criticalThinking: 8 };
const section = { pages, counts, avoid: [] };
const topic = (name: string, n: number, types: TopicMapItem['suggestedTypes']): TopicMapItem => ({
	topicId: name,
	title: name,
	pageNumbers: [n],
	summary: name,
	learningObjectives: [name],
	keyTerms: [],
	estimatedQuestionCapacity: 3,
	suggestedTypes: types
});
describe('bounded mixed readings', () => {
	test('distributes real text, scopes types and never makes a slot from a blank slide', () => {
		const topics = [
			topic('Optics', 1, ['learn', 'clinical']),
			topic('Other', 3, ['criticalThinking'])
		];
		const ideas = sectionPlan(
			{
				...section,
				topics,
				pages: pages.map((p) => (p.pageNumber === 2 ? p : { ...p, text: p.text.repeat(24) }))
			},
			{ learn: 3, clinical: 1, criticalThinking: 2 }
		);
		const plan = appendWave(undefined, ideas, 1, SECTION_SIZE);
		expect(plan.workerBatches.map((b) => b.plannedCount)).toEqual([2, 4]);
		expect(plan.workerBatches[1].questionType).toBeUndefined();
		for (const a of plan.topicAllocations) {
			expect(a.sourcePages).toEqual(a.questionType === 'criticalThinking' ? [3] : [1]);
			expect(a.notes).toContain(a.questionType === 'criticalThinking' ? 'Other' : 'Optics');
		}
		expect(sectionPlan({ ...section, topics: [] })).toEqual([]);
		expect(() => sectionPlan({ ...section, pages: [pages[1]] })).toThrow(/usable text/);
	});
	test('larger runs mix types without paying for a full planning pass or assigning one type twice', () => {
		const input = {
			...section,
			pages: Array.from({ length: 105 }, (_, i) => ({ pageNumber: i + 1, text: passage.repeat(6) }))
		};
		const targets = sectionTargets(counts, 0);
		const ideas = sectionPlan(input);
		expect(ideas).toEqual(sectionPlan(input));
		const plan = appendWave(undefined, ideas, 1, SECTION_SIZE);
		expect(new Set(plan.topicAllocations.map((a) => a.topicId)).size).toBe(ideas.length);
		expect(plan.workerBatches.every((b) => b.plannedCount <= 5)).toBeTrue();
		expect(new Set(ideas.flatMap((a) => a.pages)).size).toBe(105);
		for (const [t, n] of Object.entries(targets))
			expect(ideas.filter((a) => a.type === t)).toHaveLength(n);
		const gaps = sectionTargets({ ...emptyCounts(), clinical: 2 }, 1, { plan, requested: counts });
		expect(gaps.learn + gaps.criticalThinking).toBe(0);
		expect(gaps.clinical).toBeGreaterThanOrEqual(2);
	});
	test('a small shared passage prioritizes one of each requested type before alternate drafts', () => {
		const ask = { learn: 1, clinical: 1, criticalThinking: 0 };
		const plan = sectionPlan({
			...section,
			counts: ask,
			pages: [{ pageNumber: 1, text: passage.repeat(6) }]
		});
		expect(plan.map((a) => a.type).sort()).toEqual(['clinical', 'learn']);
		expect(sectionTargets({ ...ask, learn: 0 }, 1)).toEqual({
			learn: 0,
			clinical: 3,
			criticalThinking: 0
		});
	});
	test('an image caption and credit alone cost no writer calls, but an illustrated rule remains eligible', () => {
		const figure = {
			pageNumber: 4,
			text: '#### Signs of a visual disturbance\n\n[Image]\n\nCourtesy of the department'
		};
		expect(() => sectionPlan({ ...section, pages: [figure] })).toThrow(/No usable text/);
		const rule = { pageNumber: 5, text: '#### Example\n[Image]\n' + passage };
		const valid = sectionPlan({ ...section, pages: [figure, rule] });
		expect(valid).toHaveLength(1);
		expect(valid[0].pages).toEqual([5]);
	});
	test('a single short slide does not generate a queue of repeated decisions', () => {
		expect(sectionPlan({ ...section, pages: pages.slice(0, 1) })).toHaveLength(1);
	});
});

const slot: QualitySlot = {
	slotId: 's1',
	topicId: 's1',
	topicTitle: 'Prisms',
	questionType: 'learn',
	objective: 'A private assignment.',
	section: true,
	evidence: evidenceForObjective(pages, [1], '', 'lesson')
};
const answer = {
	slotId: 's1',
	topicTitle: 'Prism displacement',
	decision: 'Predict displacement from the power of a prism at the reference distance.',
	stem: 'What displacement does a 4 prism diopter lens produce at one meter?',
	options: ['1 cm', '2 cm', '4 cm', '8 cm'],
	answerIndex: 2,
	rationale:
		'At one meter each prism diopter contributes one centimeter, giving four centimeters in total. Eight centimeters would require twice the test distance.',
	evidence: [{ citationId: 'p1c0' }]
};
const verified = { ...answer, evidence: [{ citationId: 'p1c0', quote: passage }] };
const right = solverChoices(answer).find((o) => o.text === '4 cm')!.id;
const solution = {
	slotId: 's1',
	defensible: [right],
	support: 'deduction' as const,
	anchor: 'displaces the target 1 cm at 1 m'
};
const review = {
	slotId: 's1',
	issue: 'none' as const,
	observation: '',
	priority: 'core' as const,
	reason: '',
	revision: ''
};
const response = (object: unknown) => ({
	object,
	latencyMs: 1,
	inputTokens: 10,
	outputTokens: 5,
	reasoningTokens: 0,
	finishReason: 'stop'
});

describe('independently checked section questions', () => {
	test('shares source text only once and constrains each assignment even in a mixed batch', () => {
		const other = {
			...slot,
			slotId: 's2',
			evidence: evidenceForObjective(pages, [3], '', 'lesson')
		};
		const body = JSON.parse(sectionRequest([slot, other], {}).prompt);
		expect(body.assignments.map((a: { allowed: string[] }) => a.allowed)).toEqual([
			['p1c0'],
			['p3c0']
		]);
		expect(
			JSON.parse(sectionRequest([slot, { ...slot, slotId: 's3' }], {}).prompt).source
		).toHaveLength(1);
		expect(() => sectionRequest([slot, slot], {})).toThrow();
		expect(() => sectionRequest([], {})).toThrow();
	});
	test('the second reader sees only the shuffled question and passages, even for targeted writing', async () => {
		const seen: string[] = [];
		const call: QualityCaller = async (req) => {
			seen.push(req.stage);
			const body = JSON.parse(req.prompt);
			if (req.stage === 'draft') return response({ questions: [answer], abstentions: [] });
			if (req.stage === 'audit') {
				expect(Object.keys(body[0]).sort()).toEqual(['choices', 'passages', 'slotId', 'stem']);
				expect(body[0].choices.map((o: { text: string }) => o.text)).not.toEqual(answer.options);
				expect(body[0].passages).toEqual([passage]);
				return response({ answers: [solution] });
			}
			return response({ reviews: [review] });
		};
		const result = await authorSection([slot], call);
		expect(result.accepted).toHaveLength(1);
		expect(result.accepted[0].keyPassage).toBe(solution.anchor);
		expect(result.accepted[0].slot.objective).toBe(answer.decision);
		expect(seen).toEqual(['draft', 'audit', 'grounding']);
		expect(
			(await authorSection([{ ...slot, section: false }], call)).accepted[0].slot.objective
		).toBe(slot.objective);
	});
	test('missing, cross-slot, conflicting and repeated drafts are withheld before spending on verification', async () => {
		for (const data of [
			{ questions: [], abstentions: [] },
			{ questions: [{ ...answer, evidence: [{ citationId: 'p3c0' }] }], abstentions: [] },
			{ questions: [answer, answer], abstentions: [] },
			{ questions: [answer], abstentions: [{ slotId: 's1', reason: 'Missing evidence' }] }
		]) {
			const result = await authorSection([slot], async (q) => {
				expect(q.stage).toBe('draft');
				return response(data);
			});
			expect(result.accepted).toHaveLength(0);
			expect(result.rejected).toHaveLength(1);
		}
	});
	test('a tie, wrong key, invented quote, duplicated answer or unsupported association cannot pass', () => {
		for (const cases of [
			[],
			[solution, solution],
			[{ ...solution, defensible: [right, right] }],
			[{ ...solution, defensible: [right === 'A' ? ('B' as const) : ('A' as const)] }],
			[{ ...solution, anchor: 'a different source' }],
			[{ ...solution, support: 'missing' as const }]
		])
			expect(matchSolution(verified, cases)).toBeUndefined();
		const input = { draft: verified, slot: { questionType: 'clinical' as const } };
		for (const cases of [
			[],
			[review, review],
			[review],
			[{ ...review, observation: 'an invented measurement' }],
			[{ ...review, observation: 'one meter', priority: 'incidental' as const }]
		])
			expect(matchReview(input, cases)).toBeUndefined();
		expect(matchReview(input, [{ ...review, observation: 'one meter' }])).toBeDefined();
	});
	test('only an explanation can be repaired, and a separate call must prove the revision', async () => {
		const revision =
			'At a distance of one meter, a four prism diopter lens produces four centimeters of displacement. At twice this distance the displacement would be eight centimeters.';
		for (const [issue, faithful, expected] of [
			['unsupported', true, 1],
			['teaching', false, 0],
			['key', true, 0],
			['choices', true, 0],
			['type', true, 0]
		] as const) {
			const result = await authorSection([slot], async ({ stage }) => {
				if (stage === 'draft') return response({ questions: [answer], abstentions: [] });
				if (stage === 'audit') return response({ answers: [solution] });
				if (stage === 'grounding') return response({ reviews: [{ ...review, issue, revision }] });
				expect(stage).toBe('review_repair');
				return response({
					decisions: [
						{
							slotId: 's1',
							premiseQuotes: [solution.anchor],
							unsupportedClauses: [],
							resolvesRival: true,
							appliesRule: true,
							faithful
						}
					]
				});
			});
			expect(result.accepted).toHaveLength(expected);
			if (expected) expect(result.accepted[0].draft.rationale).toBe(revision);
		}
	});
});

describe('replenishing a crowded reading', () => {
	test('suppresses reference pages, unanswered prompts and image credits without discarding previously cited rules', () => {
		const lesson = [
			'# References\nMultiple titles and links that are already well above the minimum length for a reading list.',
			'# Case 1\nWhich answer would you choose if every observation changed and the image was missing?',
			'# Case 2\n[Image]\nImage courtesy of a university education department with a very long name',
			passage,
			passage + ' A second measurement confirms a different effect.'
		].map((text, i) => ({ text, pageNumber: i + 1 }));
		const w = readingWeights(lesson, [passage]);
		expect(w.slice(1, 4)).toEqual([0, 0, 0]);
		expect(w[4]).toBeGreaterThan(0);
		expect(w[5]).toBeGreaterThan(w[4]);
		expect(w[4]).toBeLessThan(readingWeights(lesson, [])[4]);
	});
	test('new windows stay inside the allowed pages for each type even with every rich page in use', () => {
		const source = Array.from({ length: 32 }, (_, i) => ({
			pageNumber: i + 1,
			text: i < 28 ? passage : '[Image]'
		}));
		const weights = readingWeights(source, []);
		const covered = source.slice(0, 28).map((p) => p.pageNumber);
		const all = source.map((p) => p.pageNumber);
		const scope = { learn: all, clinical: all.slice(0, 14), criticalThinking: all.slice(14) };
		const need = { ...emptyCounts(), clinical: 3, criticalThinking: 2 };
		const plan = appendWave(undefined, [], 1);
		const ideas = refillSections(need, scope, covered, plan, 1, weights);
		expect(new Set(ideas.map((o) => o.type))).toEqual(new Set(['clinical', 'criticalThinking']));
		expect(
			ideas.every((o) => o.section && o.pages.every((n) => scope[o.type].includes(n) && n <= 28))
		).toBe(true);
		const next = appendWave(plan, ideas, 2, SECTION_SIZE);
		const more = refillSections(need, scope, covered, next, 2, weights);
		expect(more.length).toBeGreaterThan(0);
		expect(more.every((o) => !ideas.some((i) => i.pages.join() === o.pages.join()))).toBe(true);
		expect(refillSections(need, scope, covered, next, 3, [])).toEqual([]);
	});
});
