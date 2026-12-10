import { describe, expect, test } from 'bun:test';
import {
	distractorIssues,
	formatPageList,
	joinContinuation,
	rationaleStyleIssues,
	unsupportedQuotes
} from '../src/convex/questionAssist/checks';
import { runAssistLoop, type AssistHit } from '../src/convex/questionAssist/loop';
import { formatAssistRequest } from '../src/convex/questionAssist/prompt';
import type { AgentTurnResult } from '../src/convex/questionStudio/provider';
import type { AssistInput, AssistStep } from '../src/convex/questionAssist/validators';

const slides =
	'Pilocarpine is a direct-acting cholinergic agonist.\n- Contracts the ciliary muscle, opening the trabecular meshwork\n- Causes miosis';

describe('quote checks', () => {
	test('quotes copied from the material pass, even with curly quotes and different case', () => {
		const rationale =
			'Pilocarpine lowers IOP because it “contracts the ciliary muscle, opening the trabecular meshwork.”';
		expect(unsupportedQuotes(rationale, slides)).toEqual([]);
	});

	test('reworded quotes are caught; one- and two-word quotes are terms, not citations', () => {
		const rationale =
			'It "relaxes the ciliary muscle and closes the meshwork" and causes "miosis" or "pupil constriction".';
		expect(unsupportedQuotes(rationale, slides)).toEqual([
			'relaxes the ciliary muscle and closes the meshwork'
		]);
	});
});

describe('style checks', () => {
	test('mentions of the source are flagged', () => {
		expect(
			rationaleStyleIssues('According to the lecture, timolol is a beta blocker.')
		).toHaveLength(1);
		expect(rationaleStyleIssues('The slides say timolol is a beta blocker.')).toHaveLength(1);
		expect(rationaleStyleIssues('See slide 12 for details.')).toHaveLength(1);
	});

	test('"it\'s not X, it\'s Y" is flagged; a plain negative is fine', () => {
		expect(rationaleStyleIssues("It's not a beta blocker, it's an alpha agonist.")).toHaveLength(1);
		expect(rationaleStyleIssues('Timolol does not cause miosis.')).toEqual([]);
	});
});

describe('distractor checks', () => {
	test('wrong count, repeats and all/none options are flagged', () => {
		expect(distractorIssues(['Timolol', 'Latanoprost'], 3, ['Pilocarpine'])).toEqual([
			'Write exactly 3 new wrong options.'
		]);
		expect(distractorIssues(['pilocarpine.'], 1, ['Pilocarpine'])).toHaveLength(1);
		expect(distractorIssues(['None of the above'], 1, ['Pilocarpine'])).toHaveLength(1);
		expect(distractorIssues(['Timolol'], 1, ['Pilocarpine'])).toEqual([]);
	});
});

test('continuations join with one space unless they start with punctuation', () => {
	expect(joinContinuation('Pilocarpine works by', 'contracting the ciliary muscle.')).toBe(
		'Pilocarpine works by contracting the ciliary muscle.'
	);
	expect(joinContinuation('It causes miosis', ', which narrows the pupil.')).toBe(
		'It causes miosis, which narrows the pupil.'
	);
});

test('page lists collapse runs', () => {
	expect(formatPageList([14, 12, 13, 20])).toBe('12–14, 20');
});

const input: AssistInput = {
	questionType: 'multiple_choice',
	stem: 'Which drug lowers IOP by contracting the ciliary muscle?',
	correct: ['Pilocarpine'],
	wrong: [],
	distractorCount: 3,
	rationale: ''
};
const hits: AssistHit[] = [{ alias: 'D1', title: 'Glaucoma Drugs', page: 12, text: slides }];
const usage = { latencyMs: 1, inputTokens: 10, outputTokens: 10, reasoningTokens: 0 };
function turnWith(calls: Array<{ name: string; input: unknown }>): AgentTurnResult {
	return {
		...usage,
		object: null,
		finishReason: 'tool_use',
		message: {
			stop_reason: 'tool_use',
			content: calls.map((c, i) => ({
				type: 'tool_use',
				id: `t${i}`,
				name: c.name,
				input: c.input
			}))
		} as unknown as AgentTurnResult['message']
	};
}
const submission = (overrides: Record<string, unknown> = {}) => ({
	distractors: ['Timolol', 'Latanoprost', 'Brimonidine'],
	rationaleMode: 'replace',
	rationale:
		'Pilocarpine "contracts the ciliary muscle, opening the trabecular meshwork," which lowers IOP. Timolol and brimonidine reduce aqueous production, and latanoprost increases uveoscleral outflow.',
	sources: [{ document: 'D1', pages: [12, 99] }],
	coverage: 'full',
	...overrides
});

async function run(turns: AgentTurnResult[], overrides: Partial<AssistInput> = {}) {
	const toolResults: string[] = [];
	const steps: AssistStep[] = [];
	const outcome = await runAssistLoop({
		input: { ...input, ...overrides },
		documents: [
			{ alias: 'D1', title: 'Glaucoma Drugs' },
			{ alias: 'D2', title: 'Autonomic Pharmacology' }
		],
		system: 'system',
		firstMessage: 'first',
		initialHits: hits,
		model: 'claude-sonnet-5-5',
		deadline: Date.now() + 100_000,
		onStep: async (step) => {
			steps.push(step);
		},
		turn: async (request) => {
			const last = request.messages.at(-1);
			if (last && Array.isArray(last.content))
				for (const block of last.content)
					if (block.type === 'tool_result') toolResults.push(String(block.content));
			return turns.shift()!;
		},
		tools: {
			search: async () => [
				{ alias: 'D1', title: 'Glaucoma Drugs', page: 13, text: 'Timolol blocks beta receptors.' },
				{
					alias: 'D2',
					title: 'Autonomic Pharmacology',
					page: 40,
					text: 'Brimonidine is an alpha-2 agonist.'
				}
			],
			readPages: async () => ({ pages: [], text: '' })
		}
	});
	return { outcome, toolResults, steps };
}

describe('assist loop', () => {
	test('a clean draft is accepted on the first submit; pages the agent never saw are dropped', async () => {
		const { outcome, steps } = await run([
			turnWith([{ name: 'submit_draft', input: submission() }])
		]);
		expect(outcome.result.distractors).toEqual(['Timolol', 'Latanoprost', 'Brimonidine']);
		expect(outcome.result.sources).toEqual([{ alias: 'D1', pageNumbers: [12] }]);
		expect(outcome.result.unverifiedQuotes).toEqual([]);
		expect(steps.at(-1)).toMatchObject({ id: 'write', status: 'done' });
		expect(outcome.result.quotes).toEqual([
			'contracts the ciliary muscle, opening the trabecular meshwork,'
		]);
	});

	test('a bad quote comes back once with reasons, then the fixed draft is accepted', async () => {
		const { outcome, toolResults, steps } = await run([
			turnWith([
				{
					name: 'submit_draft',
					input: submission({
						rationale: 'Pilocarpine "relaxes the ciliary body and closes the angle" to lower IOP.'
					})
				}
			]),
			turnWith([{ name: 'submit_draft', input: submission() }])
		]);
		expect(toolResults[0]).toContain('not word for word');
		expect(steps.find((step) => step.id === 'check' && step.status === 'done')?.items).toEqual([
			'Quote didn’t match the material: “relaxes the ciliary body and closes the angle”'
		]);
		expect(outcome.result.unverifiedQuotes).toEqual([]);
	});

	test('a search result counts as material the rationale can quote', async () => {
		const { outcome, steps } = await run([
			turnWith([{ name: 'search_course_material', input: { query: 'timolol' } }]),
			turnWith([
				{
					name: 'submit_draft',
					input: submission({
						rationale:
							'Pilocarpine "contracts the ciliary muscle, opening the trabecular meshwork." Timolol "blocks beta receptors" and lowers aqueous production instead.',
						sources: [{ document: 'D1', pages: [12, 13] }]
					})
				}
			])
		]);
		expect(outcome.result.unverifiedQuotes).toEqual([]);
		expect(outcome.result.sources).toEqual([{ alias: 'D1', pageNumbers: [12, 13] }]);
		expect(steps.find((step) => step.id === 'search-1' && step.status === 'done')?.items).toEqual([
			'Glaucoma Drugs · p. 13',
			'Autonomic Pharmacology · p. 40'
		]);
	});

	test('a draft can cite several documents; unknown, repeated and unseen ones are dropped', async () => {
		const { outcome } = await run([
			turnWith([{ name: 'search_course_material', input: { query: 'brimonidine' } }]),
			turnWith([
				{
					name: 'submit_draft',
					input: submission({
						sources: [
							{ document: 'd2', pages: [40, 41] },
							{ document: 'D1', pages: [99] },
							{ document: 'D2', pages: [40] },
							{ document: 'D9', pages: [1] }
						]
					})
				}
			])
		]);
		expect(outcome.result.sources).toEqual([
			{ alias: 'D2', pageNumbers: [40] },
			{ alias: 'D1', pageNumbers: [12, 13] }
		]);
	});

	test('appending to the curator’s rationale strips their text if the model repeats it', async () => {
		const existing = 'Pilocarpine is a cholinergic agonist';
		const { outcome } = await run(
			[
				turnWith([
					{
						name: 'submit_draft',
						input: submission({
							rationaleMode: 'append',
							rationale: `${existing} that "causes miosis" and opens the meshwork.`
						})
					}
				])
			],
			{ rationale: existing }
		);
		expect(outcome.result.rationaleMode).toBe('append');
		expect(outcome.result.rationale).toBe('that "causes miosis" and opens the meshwork.');
	});

	test('true/false questions keep no wrong options', async () => {
		const { outcome } = await run([turnWith([{ name: 'submit_draft', input: submission() }])], {
			questionType: 'true_false',
			distractorCount: 0
		});
		expect(outcome.result.distractors).toEqual([]);
	});

	test('select-multiple questions accept any number of new options', async () => {
		const many = [
			'Timolol',
			'Latanoprost',
			'Brimonidine',
			'Dorzolamide',
			'Netarsudil',
			'Betaxolol',
			'Apraclonidine'
		];
		const { outcome } = await run(
			[turnWith([{ name: 'submit_draft', input: submission({ distractors: many }) }])],
			{ correct: ['Pilocarpine', 'Carbachol'], distractorCount: 7 }
		);
		expect(outcome.result.distractors).toEqual(many);
	});
});

test('matching and fill-in-the-blank requests list their answers in their own terms', () => {
	const base = {
		className: 'Class',
		moduleTitle: 'Module',
		documents: [],
		examples: [],
		initialHits: ''
	};
	const matching = formatAssistRequest({
		...base,
		input: {
			...input,
			questionType: 'matching',
			correct: ['CRAO → Cherry-red spot', 'BRAO → Hollenhorst plaque'],
			wrong: ['Macular star'],
			distractorCount: 0
		}
	});
	expect(matching).toContain(
		'Pairs (all correct):\n- CRAO → Cherry-red spot\n- BRAO → Hollenhorst plaque'
	);
	expect(matching).toContain('Unpaired answers (keep): Macular star');
	const fitb = formatAssistRequest({
		...base,
		input: {
			...input,
			questionType: 'fill_in_the_blank',
			correct: ['90', 'ninety'],
			distractorCount: 0
		}
	});
	expect(fitb).toContain('Accepted answers: 90 | ninety');
});
