import { expect, test } from 'bun:test';
import type { Id } from '../src/convex/_generated/dataModel';
import { STAGE_MODELS } from '../src/convex/aiModels';
import {
	inspectDrafts,
	checkedSuggestions,
	type EditorialCheck
} from '../src/convex/questionStudio/editorial';
import type { CandidateQuestion } from '../src/convex/questionStudio/shared';
import type { QualityCaller } from '../src/convex/questionStudio/quality';
import { solverChoices } from '../src/convex/questionStudio/solution';

const quote = 'Power in diopters equals the reciprocal of the focal length in meters.';
const item: CandidateQuestion = {
	topicId: 'unique',
	topicTitle: 'Power',
	type: 'multiple_choice',
	questionType: 'learn',
	stem: 'What power corresponds to a focal length of 0.5 m?',
	options: ['1 D', '2 D', '3 D', '4 D'],
	correctAnswers: ['2 D'],
	rationale: 'Compute the reciprocal of the focal length.',
	metadata: { sourceDocumentId: 'doc' as Id<'contentLib'>, model: 'example' },
	sourcePageNumbers: [2],
	sourceCitations: [
		{ citationId: 'p2', pageNumber: 2, noteFile: 'Lens', chunkTitle: 'Power', chunkIndex: 0, quote }
	],
	similarQuestionIds: [],
	duplicateRisk: 'low'
};
const replacement =
	'Divide one by the focal length in meters. A focal length of 0.5 m means 2 D. A 1 D lens would instead have a focal length of 1 m.';
const answer = solverChoices(item).find((o) => o.text === '2 D')!.id;
const audit = {
	id: item.topicId,
	bestAnswer: answer,
	acceptableAnswers: [answer],
	sourceComplete: true,
	distractorSet: true,
	rationaleTeaches: false,
	correctType: true,
	highYield: true,
	verdict: 'edit',
	why: 'Apply the formula and distinguish the units.',
	replacement
};
const response = (object: unknown) => ({
	object,
	finishReason: 'end_turn',
	latencyMs: 100,
	inputTokens: 100,
	outputTokens: 50,
	reasoningTokens: 20
});
const proposal: EditorialCheck = { id: 'unique', issue: 'teaching', note: audit.why, replacement };
const decision = {
	slotId: 'unique',
	premiseQuotes: ['reciprocal of the focal length'],
	unsupportedClauses: [],
	resolvesRival: true,
	appliesRule: true,
	faithful: true
};

test('final reader gets quoted evidence and shuffled choices without a key', async () => {
	const call: QualityCaller = async (r) => {
		const [sent] = JSON.parse(r.prompt);
		expect(sent).toEqual({
			id: item.topicId,
			type: 'learn',
			stem: item.stem,
			options: solverChoices(item),
			quotes: [quote],
			rationale: item.rationale
		});
		return response({ checks: [audit] });
	};
	expect(await inspectDrafts([item], call)).toEqual([proposal]);
});

test('uncertain keys, missing and duplicate audit rows cannot yield suggestions', async () => {
	for (const checks of [
		[audit, audit],
		[],
		[{ ...audit, bestAnswer: 'unclear' }],
		[{ ...audit, acceptableAnswers: ['A', 'B'] }],
		[{ ...audit, id: 'unrelated' }]
	]) {
		const [row] = await inspectDrafts([item], async () => response({ checks }));
		expect(['incomplete', 'answer']).toContain(row.issue);
		expect(row.replacement).toBeUndefined();
	}
});

test('an independent proof can authorize a suggestion, never change the underlying item', async () => {
	const original = structuredClone(item);
	let called = false;
	const accepted = await checkedSuggestions([item], [proposal], async (r) => {
		called = r.model === STAGE_MODELS.review;
		const input = JSON.parse(r.prompt).items[0];
		expect(input.explanation).toBe(replacement);
		expect(input.evidence).toEqual([quote]);
		return response({ decisions: [decision] });
	});
	expect(called).toBe(true);
	expect(accepted.get('unique')).toBe(replacement);
	expect(item).toEqual(original);
});

test('fabricated quotes, incomplete proof, ambiguous decisions and failed calls leave only a warning', async () => {
	for (const decisions of [
		[],
		[decision, decision],
		[{ ...decision, premiseQuotes: ['absent from the evidence'] }],
		[{ ...decision, unsupportedClauses: ['unproven'] }],
		[{ ...decision, appliesRule: false }],
		[{ ...decision, resolvesRival: false }]
	]) {
		expect(
			(await checkedSuggestions([item], [proposal], async () => response({ decisions }))).size
		).toBe(0);
	}
	expect(
		(
			await checkedSuggestions([item], [proposal], async () => {
				throw Error('time limit');
			})
		).size
	).toBe(0);
});

test('a bad edit never reaches proof', async () => {
	let calls = 0;
	const inputs: EditorialCheck[] = [
		{ ...proposal, issue: 'choices' },
		{ ...proposal, replacement: 'Option B is the best answer. ' + replacement },
		{ ...proposal, replacement: 'Too short.' },
		{ ...proposal, replacement: 'According to the slide, ' + replacement },
		{ ...proposal, replacement: replacement.repeat(50) }
	];
	await checkedSuggestions([item], inputs, async () => {
		calls++;
		return response({ decisions: [decision] });
	});
	expect(calls).toBe(0);
});
