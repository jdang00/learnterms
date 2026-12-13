import { describe, expect, test } from 'bun:test';
import { findGaps } from '../src/convex/questionStudio/gapPlan';
import { solverChoices } from '../src/convex/questionStudio/solution';
import { authorBatch } from '../src/convex/questionStudio/author';
import { exactExcerpt, supportingExcerpts } from '../src/convex/questionStudio/evidence';
import {
	planContrasts,
	sectionWindows,
	supportScope
} from '../src/convex/questionStudio/contrastPlan';
import {
	appendWave,
	readablePages,
	remainingCounts,
	selectWave,
	type Objective
} from '../src/convex/questionStudio/coverage';
import { answerText } from '../src/convex/questionStudio/duplicates';
import {
	evidenceForObjective,
	type QualityCall,
	type QualityCaller,
	type QualitySlot
} from '../src/convex/questionStudio/quality';
import { coordinatePlan, repeatDecisions } from '../src/convex/questionStudio/setReview';
import {
	candidateToQuestionInsert,
	mechanicalCandidateGate
} from '../src/convex/questionStudio/candidates';
import type { Id } from '../src/convex/_generated/dataModel';
import type { CandidateQuestion } from '../src/convex/questionStudio/shared';

const passage =
	'Power is the reciprocal of focal length in meters. A positive lens has positive focal length.';
const pages = [
	{ pageNumber: 3, text: passage },
	{ pageNumber: 7, text: 'This is a different comparison outside the assignment.' }
];
const counts = { learn: 1, clinical: 0, criticalThinking: 0 };
const slot: QualitySlot = {
	slotId: 'alpha',
	topicId: 'alpha',
	topicTitle: 'Optics',
	questionType: 'learn',
	objective: 'Use a lens power to determine signed focal length',
	evidence: evidenceForObjective(pages, [3], 'power', 'Notes')
};
const original =
	'The reciprocal of four diopters is 0.25 meters. A positive lens has a positive focal length, so a negative focal length cannot fit.';
const alternative =
	'Take the reciprocal of the power to get the focal length in meters. A positive power places the result at +0.25 m. The larger magnitude corresponds to a weaker lens.';
const question = {
	slotId: 'alpha',
	stem: 'Which focal length corresponds to a +4.00 D lens?',
	options: ['−0.50 m', '+0.50 m', '−0.25 m', '+0.25 m'],
	answerIndex: 3,
	rationale: original,
	evidence: [{ citationId: 'p3c0' }]
};
const idFor = (index: number) =>
	solverChoices(question).find((o) => o.text === question.options[index])!.id;
const solution = {
	slotId: 'alpha',
	answerId: idFor(3),
	defensible: [idFor(3)],
	keyPassage: 'Power is the reciprocal of focal length',
	alsoUse: [] as { citationId: string; excerpt: string }[],
	support: 'deduction',
	rationale: alternative,
	concern: ''
};
const verdict = {
	slotId: 'alpha',
	decisiveFact: 'Use the signed reciprocal.',
	priority: 'core',
	closestId: 'B',
	supported: true,
	missingPremise: '',
	unsupportedA: '',
	unsupportedB: '',
	useful: true,
	plausible: true,
	caseClue: '',
	typeMatches: true,
	repeats: false,
	bestExplanation: 'b',
	revision: '',
	reason: 'The sign and reciprocal resolve all four choices.'
};
const responses = () => ({
	draft: { questions: [question], abstentions: [] as { slotId: string; reason: string }[] },
	audit: { solutions: [solution] },
	grounding: { reviews: [verdict] }
});
function fakeCall(fn: (request: QualityCall) => unknown): QualityCaller {
	return async (req) => ({
		object: fn(req),
		latencyMs: 1,
		inputTokens: 100,
		outputTokens: 100,
		reasoningTokens: 50,
		finishReason: 'end_turn'
	});
}
async function attempt(data = responses(), target = slot) {
	const log: QualityCall[] = [];
	const result = await authorBatch(
		[target],
		fakeCall((req) => {
			log.push(req);
			return data[req.stage as keyof typeof data];
		}),
		{ existing: ['A different decision'], reserved: ['Work in flight'] }
	);
	return { ...result, log };
}

describe('evidence and author independence', () => {
	test('the solver gets the exact passage, question and choices, with no proposed answer or planning clues', async () => {
		const result = await attempt();
		expect(result.log.map((c) => c.stage)).toEqual(['draft', 'audit', 'grounding']);
		expect(JSON.parse(result.log[1].prompt)).toEqual({
			items: [
				{
					slotId: 'alpha',
					stem: question.stem,
					options: solverChoices(question),
					passages: [passage]
				}
			]
		});
		expect(result.log[1].prompt).not.toContain('Work in flight');
		expect(JSON.parse(result.log[0].prompt).reservedObjectives).toEqual(['Work in flight']);
		expect(JSON.parse(result.log[2].prompt).exclusions).toEqual(['A different decision']);
		expect(result.accepted[0]?.draft.rationale).toBe(alternative);
		expect(result.accepted[0]?.draft.evidence).toEqual([{ citationId: 'p3c0', quote: passage }]);
		expect(result.rejected).toHaveLength(0);
	});
	test('missing, ambiguous, contradictory and untraceable solutions stop before the editor', async () => {
		for (const solutions of [
			[],
			[solution, solution],
			[{ ...solution, answerId: idFor(1) }],
			[{ ...solution, defensible: [] }],
			[{ ...solution, alsoUse: [{ citationId: 'p7c0', excerpt: 'A different comparison.' }] }],
			[{ ...solution, defensible: [idFor(1), idFor(3)] }],
			[{ ...solution, support: 'missing' }],
			[{ ...solution, keyPassage: 'A plausible but invented quotation.' }]
		]) {
			const row = await attempt({ ...responses(), audit: { solutions } });
			expect(row.accepted).toHaveLength(0);
			expect(row.rejected).toHaveLength(1);
			expect(row.log).toHaveLength(2);
		}
	});
	test('unknown or neighboring excerpt IDs, duplicate drafts and abstention conflicts consume no verification calls', async () => {
		for (const draft of [
			{ questions: [{ ...question, evidence: [{ citationId: 'p7c0' }] }], abstentions: [] },
			{ questions: [question, question], abstentions: [] },
			{ questions: [question], abstentions: [{ slotId: 'alpha', reason: 'Cannot support this.' }] }
		]) {
			const row = await attempt({ ...responses(), draft });
			expect(row.accepted).toHaveLength(0);
			expect(row.log).toHaveLength(1);
		}
	});
	test('the final review must be complete, unique and independently positive in every dimension', async () => {
		for (const reviews of [
			[],
			[verdict, verdict],
			...[
				{ supported: false },
				{ useful: false },
				{ plausible: false },
				{ repeats: true },
				{ typeMatches: false },
				{ bestExplanation: 'neither' },
				{ priority: 'incidental' },
				{ missingPremise: 'No solution in passages.' },
				{ unsupportedB: 'One unsupported clause.' },
				{ closestId: 'D' },
				{ decisiveFact: '' }
			].map((x) => [{ ...verdict, ...x }])
		]) {
			const result = await attempt({ ...responses(), grounding: { reviews } });
			expect(result.accepted).toHaveLength(0);
			expect(result.rejected).toHaveLength(1);
		}
	});
	test('the writer must not signal the lone key with three variants of a single option or turn Learn into a vignette', async () => {
		for (const changes of [
			{ stem: 'A patient uses a +4.00 D lens. What is its focal length?' },
			{
				options: [
					'Optical device type 1',
					'Optical device type 2',
					'Optical device type 3',
					'Another instrument'
				]
			}
		]) {
			const data = responses();
			data.draft.questions = [{ ...question, ...changes }];
			const result = await attempt(data);
			expect(result.log).toHaveLength(1);
			expect(result.rejected[0].previous).toContain('Choices');
		}
	});
	test('a clinical case needs an observed clue in the actual stem', async () => {
		const clinical = { ...slot, questionType: 'clinical' as const };
		const caseData = responses();
		caseData.draft.questions = [
			{ ...question, stem: 'A patient wears a +4.00 D lens. What focal length does it have?' }
		];
		const id = solverChoices(caseData.draft.questions[0]).find(
			(o) => o.text === question.options[3]
		)!.id;
		caseData.audit.solutions = [{ ...solution, answerId: id, defensible: [id] }];
		caseData.grounding.reviews = [{ ...verdict, caseClue: 'unknown finding' }];
		const result = await attempt(caseData, clinical);
		expect(result.log.map((r) => r.stage)).toEqual(['draft', 'audit', 'grounding']);
		expect(result.rejected[0].reasons[0]).toContain('Wrong question type');
		caseData.grounding.reviews = [{ ...verdict, caseClue: '+4.00 D' }];
		expect((await attempt(caseData, clinical)).accepted).toHaveLength(1);
	});
	test('the solver maps letter labels back to the visible choice across shuffled stems', async () => {
		const positions = new Set<string>();
		for (let i = 1; i <= 20; i++) {
			const data = responses();
			const q = { ...question, stem: 'Lens ' + i + '. ' + question.stem };
			const id = solverChoices(q).find((c) => c.text === q.options[q.answerIndex])!.id;
			positions.add(id);
			data.draft.questions = [q];
			data.audit.solutions = [{ ...solution, answerId: id, defensible: [id] }];
			expect((await attempt(data)).accepted).toHaveLength(1);
		}
		expect(positions.size).toBe(4);
	});
	test('rejection of an edited explanation cannot be bypassed with a bare affirmative verdict', async () => {
		const data = responses();
		data.audit.solutions = [
			{
				...solution,
				rationale:
					'The lecture says that option D is the best answer here. None of the others was correct based on our lecture slides.'
			}
		];
		expect((await attempt(data)).accepted).toHaveLength(0);
	});
	test('section writers must return their own decision and can cite only their assigned section', async () => {
		const data = responses();
		const proposed = {
			...question,
			topicTitle: 'Power to distance',
			decision: 'Take the reciprocal of lens power in diopters.'
		};
		data.draft.questions = [proposed];
		const result = await attempt(data, { ...slot, section: true });
		expect(result.accepted[0]?.slot.objective).toBe(proposed.decision);
		expect(result.log[0].context).toContain(passage);
		expect(result.log[0].context).not.toContain(pages[1].text);
		expect(result.log[0].prompt).not.toContain(passage);
	});
});

describe('supporting evidence and revision checks', () => {
	test('matching preserves the source signs, whitespace, special characters and capitalization', () => {
		const text = 'When power is +4.00 D (measured),\nuse 0.25 m.';
		expect(exactExcerpt(text, '+4.00 d (measured), use 0.25 m.')).toBe(
			'+4.00 D (measured),\nuse 0.25 m.'
		);
		expect(exactExcerpt(text, '-4.00 D (measured)')).toBeUndefined();
		expect(exactExcerpt(text, '+4x00 D (measured)')).toBeUndefined();
	});
	test('supporting evidence stays within each type and only an exact extra passage can be attached', async () => {
		const supplement = 'A positive lens with a longer focal length has a lower power.';
		const source = [...pages, { pageNumber: 9, text: supplement }];
		const topic = {
			topicId: 'a',
			title: 'Optics',
			summary: 'Optics',
			pageNumbers: [3, 9],
			learningObjectives: [],
			keyTerms: [],
			estimatedQuestionCapacity: 2,
			suggestedTypes: ['learn' as const]
		};
		const scope = supportScope({
			pages: source,
			counts: { ...counts, clinical: 2 },
			topics: [topic],
			avoid: []
		});
		expect(scope).toEqual({ learn: [3, 9], clinical: [], criticalThinking: [] });
		const support = source.filter((p) => scope.learn.includes(p.pageNumber));
		const eligible = supportingExcerpts(
			{
				...question,
				evidence: [{ citationId: 'p3c0', quote: passage }],
				options: ['A positive lens', 'focal length', 'Power', 'A negative lens']
			},
			slot,
			support
		);
		expect(eligible.map((c) => c.pageNumber)).toEqual([9]);
		for (const [citationId, excerpt, pass] of [
			['p9c0', 'longer focal length', true],
			['p7c0', 'longer focal length', false],
			['p9c0', 'a different claim', false]
		] as const) {
			const data = responses();
			data.draft.questions[0] = {
				...question,
				options: ['Negative lens power', 'Stronger positive lens', 'Lower power', 'Positive lens']
			};
			data.audit.solutions[0] = { ...solution, alsoUse: [{ citationId, excerpt }] };
			const result = await authorBatch(
				[slot],
				fakeCall((r) => data[r.stage as keyof typeof data]),
				{},
				{ support }
			);
			expect(result.accepted.length).toBe(Number(pass));
			if (pass)
				expect(result.accepted[0].draft.evidence[1]).toEqual({ citationId, quote: supplement });
		}
	});
	test('a revised explanation is held back unless a fresh check proves the rule and rival with matching quotes', async () => {
		const revision =
			'A lens power of four diopters gives a reciprocal focal length of one quarter meter. The positive power makes the negative quarter meter choice inconsistent with the sign.';
		for (const [change, pass] of [
			[{}, true],
			[{ premiseQuotes: [] }, false],
			[{ premiseQuotes: ['A claim not in the cited passage'] }, false],
			[{ resolvesRival: false }, false],
			[{ unsupportedClauses: ['outside fact'] }, false]
		] as const) {
			const data = {
				...responses(),
				grounding: { reviews: [{ ...verdict, bestExplanation: 'neither', revision }] },
				review_repair: {
					decisions: [
						{
							slotId: 'alpha',
							faithful: true,
							resolvesRival: true,
							appliesRule: true,
							premiseQuotes: [passage],
							unsupportedClauses: [],
							...change
						}
					]
				}
			};
			const result = await authorBatch(
				[slot],
				fakeCall((r) => data[r.stage as keyof typeof data]),
				{}
			);
			expect(result.calls).toHaveLength(4);
			expect(result.accepted.length).toBe(Number(pass));
			if (pass) expect(result.accepted[0].draft.rationale).toBe(revision);
		}
	});
});

describe('coverage', () => {
	test('a second reading must identify a new supported clue within the requested type and page scope', async () => {
		const d = {
			type: 'learn' as const,
			topic: 'power',
			task: 'Find the focal length for a specified power',
			clue: 'positive lens has positive',
			page: 3,
			related: []
		};
		const input = { pages, counts, avoid: ['Distinguish optical media'] };
		const result = await findGaps(
			input,
			[7, 7],
			fakeCall(() => ({
				decisions: [
					d,
					d,
					{ ...d, task: 'Name a formula from outside the source', clue: 'the tiny university' },
					{ ...d, task: 'A decision depending on an unknown page', related: [77] },
					{ ...d, task: 'Extra patient problem about power signs', type: 'clinical' }
				]
			}))
		);
		expect(result).toEqual([{ title: d.topic, objective: d.task, type: d.type, pages: [3] }]);
		expect(
			await findGaps(
				input,
				[],
				fakeCall(() => {
					throw Error('outage');
				})
			)
		).toEqual([]);
	});
	test('unreadable pages and invented or incompatible references have no route to a writer', async () => {
		const blank = { pageNumber: 4, text: '## Slide 4\n![](picture.png)' };
		expect(readablePages([blank])).toEqual([]);
		const result = await planContrasts(
			{ pages: [...pages, blank], counts, avoid: [] },
			fakeCall(() => ({
				decisions: [[3], [4], [5], [3, 999], []].map((support) => ({
					topic: 'Lens power',
					answer: 'positive lens',
					rival: 'negative lens',
					decidingRule: 'A positive lens has positive focal length.',
					support
				}))
			}))
		);
		expect(result.pool).toHaveLength(1);
		expect(result.pool[0].pages).toEqual([3]);
		const input = {
			counts: { ...counts, clinical: 2 },
			avoid: [],
			pages: pages.map((p) => ({ ...p, text: p.text.repeat(10) })),
			topics: [
				{
					topicId: 'one',
					title: 'Lens power',
					pageNumbers: [3],
					learningObjectives: ['Optics'],
					suggestedTypes: ['learn' as const],
					summary: '',
					keyTerms: [],
					estimatedQuestionCapacity: 3
				}
			]
		};
		const sections = sectionWindows(input);
		expect(sections.length).toBeGreaterThan(0);
		expect(sections.every((o) => o.type === 'learn' && o.pages.join(',') === '3')).toBe(true);
	});
	test('the planner prioritizes underused pages and preserves type gaps and section isolation', () => {
		const o: Objective = {
			title: 'A',
			type: 'learn',
			pages: [2],
			objective: 'Why the positive lens converges light'
		};
		const b = { ...o, pages: [10], objective: 'Compute angular magnification from a telescope' };
		const skipped = { ...o, pages: [7], objective: 'Infer the location of an image' };
		const section = { ...o, section: true, pages: [35, 37] };
		const result = selectWave([o, b, skipped, section], counts, 1, [skipped.objective], [2, 2, 2]);
		expect(result.selected).toEqual([b]);
		expect(result.spare).toEqual([o, section]);
		const plan = appendWave(undefined, [o, section, { ...section, pages: [38, 40] }], 1);
		expect(plan.workerBatches).toHaveLength(3);
		expect(plan.workerBatches[1].sourcePages).toEqual([35, 37]);
		expect(
			remainingCounts({ ...counts, clinical: 2 }, [
				{ questionType: 'learn' },
				{ questionType: 'learn' }
			])
		).toEqual({ learn: 0, clinical: 2, criticalThinking: 0 });
	});
	test('the coordinator can remove redundant ideas but cannot invent assignments or suppress earlier work', async () => {
		const pool = Array.from({ length: 11 }, (_, i) => ({
			title: 'A',
			type: 'learn' as const,
			pages: [2],
			objective: 'Distinguish ' + i
		}));
		const kept = await coordinatePlan(
			pool,
			['Saved'],
			fakeCall(() => ({
				repeats: [
					{ earlier: 'bank0', later: 'idea2', sharedFact: 'same key' },
					{ earlier: 'idea2', later: 'idea4', sharedFact: 'earlier removed' },
					{ earlier: 'idea9', later: 'idea3', sharedFact: 'backwards' },
					{ earlier: 'idea0', later: 'idea6', sharedFact: 'reversal' }
				]
			}))
		);
		expect(kept).toEqual(pool.filter((_, i) => ![2, 6].includes(i)));
		expect(
			await coordinatePlan(
				pool,
				[],
				fakeCall(() => {
					throw Error('outage');
				})
			)
		).toEqual(pool);
	});
	test('small plans still check a concurrent proposal even with just one idea', async () => {
		const pool = [
			{
				title: 'One item',
				type: 'learn' as const,
				pages: [2],
				objective: 'Convert focal length to power'
			}
		];
		expect(
			await coordinatePlan(
				pool,
				['Use reciprocal to find diopters'],
				fakeCall(() => ({
					repeats: [{ earlier: 'bank0', later: 'idea0', sharedFact: 'Use reciprocal' }]
				}))
			)
		).toEqual([]);
	});
	test('whole-set review can only eliminate a later repeat of a retained or existing question', () => {
		const entry = (id: string) => ({ id, text: id });
		const link = (earlier: string, later: string) => ({ earlier, later, sharedFact: 'Power' });
		expect(
			repeatDecisions([entry('bank')], ['first', 'second', 'third'].map(entry), [
				link('first', 'first'),
				link('second', 'first'),
				link('bank', 'second'),
				link('first', 'second'),
				link('second', 'third'),
				link('third', 'bank'),
				link('made-up', 'third')
			])
		).toEqual([{ topicId: 'second', reason: 'Power' }]);
	});
	test('numeric signs and stored option IDs survive grading and reshuffling', () => {
		const candidate: CandidateQuestion = {
			...question,
			type: 'multiple_choice',
			questionType: 'learn',
			topicId: 'q',
			topicTitle: 'Lens power',
			sourcePageNumbers: [3],
			sourceCitations: [{ ...slot.evidence[0], quote: passage }],
			correctAnswers: ['+0.25 m'],
			duplicateRisk: 'low',
			similarQuestionIds: [],
			metadata: { model: 'test', sourceDocumentId: 'doc' as Id<'contentLib'> }
		};
		expect(mechanicalCandidateGate(candidate).pass).toBe(true);
		const insert = candidateToQuestionInsert(candidate, 'mod' as Id<'module'>, 1);
		expect(
			answerText({
				...insert,
				_id: 'id' as Id<'question'>,
				options: insert.options.map((o) => o.id + ':' + o.text)
			})
		).toBe('+0.25 m');
		expect(mechanicalCandidateGate({ ...candidate, sourcePageNumbers: [3, 4] }).pass).toBe(false);
		const compared = candidateToQuestionInsert(
			{
				...candidate,
				stem: 'Which values are <70 or >100?',
				rationale: 'Below <70 and above >100 are outside the interval.'
			},
			'mod' as Id<'module'>,
			1
		);
		expect(compared.stem).toBe('Which values are <70 or >100?');
		expect(compared.rationale).toContain('<70 and above >100');
		expect(compared.searchText).toContain('<70 or >100');
	});
});

test('an indirect explanation is replaced only by a separately proven alternative', async () => {
	const indirect =
		'The reciprocal of four diopters is 0.25 meters. A negative value is not given as the focal length for this positive lens.';
	for (const [supported, approved] of [
		[true, true],
		[true, false],
		[false, true]
	]) {
		const data = {
			...responses(),
			audit: { solutions: [{ ...solution, rationale: indirect }] },
			grounding: { reviews: [{ ...verdict, unsupportedA: supported ? '' : 'Missing detail' }] },
			review_repair: {
				decisions: [
					{
						slotId: 'alpha',
						faithful: approved,
						resolvesRival: true,
						appliesRule: true,
						premiseQuotes: [passage],
						unsupportedClauses: []
					}
				]
			}
		};
		const result = await authorBatch(
			[slot],
			fakeCall((r) => data[r.stage as keyof typeof data]),
			{}
		);
		expect(result.calls.length).toBe(supported ? 4 : 3);
		expect(result.accepted[0].draft.rationale).toBe(supported && approved ? original : indirect);
	}
});
