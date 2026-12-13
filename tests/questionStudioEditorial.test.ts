import { expect, test } from 'bun:test';
import type { Id } from '../src/convex/_generated/dataModel';
import {
	itemWritingIssues,
	reviewFlags,
	wordingConcern
} from '../src/convex/questionStudio/checks';
import { STAGE_MODELS } from '../src/convex/aiModels';
import {
	inspectDrafts,
	checkedSuggestions,
	type EditorialCheck
} from '../src/convex/questionStudio/editorial';
import type { CandidateQuestion } from '../src/convex/questionStudio/shared';
import type { QualityCaller } from '../src/convex/questionStudio/quality';
import { checkedRevisions } from '../src/convex/questionStudio/revisions';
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

const patch = {
	id: item.topicId,
	stem: 'A lens has a focal length of 0.5 m. What is its power?',
	rivals: ['1 D', '4 D', '0.5 D'],
	rationale: replacement
};
const fixed = {
	...item,
	stem: patch.stem,
	options: ['1 D', '2 D', '4 D', '0.5 D'],
	rationale: replacement
};
const fixedAnswer = solverChoices(fixed).find((o) => o.text === '2 D')!.id;
function reviewRevision(fail?: string) {
	const stages: string[] = [];
	const call: QualityCaller = async (request) => {
		const { stage, prompt } = request;
		const writing = stage === 'review_repair' && Array.isArray(JSON.parse(prompt));
		stages.push(writing ? 'editor' : stage);
		if (writing) {
			expect(JSON.parse(prompt)[0].concern).toBe(proposal.note);
			return response({
				edits:
					fail === 'duplicate'
						? [patch, patch]
						: fail === 'key'
							? [{ ...patch, rivals: ['1 D', '2 D', '3 D'] }]
							: [patch]
			});
		}
		expect(prompt).not.toContain(proposal.note);
		if (fail === 'timeout') throw Error('timeout');
		if (stage === 'audit') {
			expect(prompt).not.toContain(replacement);
			const sent = JSON.parse(prompt).items[0];
			expect(Object.keys(sent).sort()).toEqual(['options', 'passages', 'slotId', 'stem']);
			expect(sent.passages).toEqual([quote]);
			expect(sent.options).toEqual(solverChoices(fixed));
			return response({
				solutions: [
					{
						slotId: item.topicId,
						answerId: fixedAnswer,
						defensible: fail === 'ambiguity' ? [fixedAnswer, fixedAnswer] : [fixedAnswer],
						keyPassage: fail === 'evidence' ? 'missing from the original' : quote,
						alsoUse: [],
						support: 'explicit',
						rationale: replacement,
						concern: ''
					}
				]
			});
		}
		if (stage === 'review')
			return response({
				checks: [
					{
						...audit,
						bestAnswer: fixedAnswer,
						acceptableAnswers: [fixedAnswer],
						rationaleTeaches: true,
						verdict: fail === 'editorial' ? 'edit' : 'keep'
					}
				]
			});
		return response({ decisions: [{ ...decision, faithful: fail !== 'proof' }] });
	};
	return { call, stages };
}

test('a whole-item suggestion needs a blind solution, a new editorial read and evidence for the rationale', async () => {
	const original = structuredClone(item);
	const { call, stages } = reviewRevision();
	const suggestions = await checkedRevisions([item], [proposal], call);
	expect(stages.sort()).toEqual(['audit', 'editor', 'review', 'review_repair']);
	expect(suggestions.get(item.topicId)).toEqual({
		stem: patch.stem,
		options: fixed.options,
		rationale: patch.rationale
	});
	expect(item).toEqual(original);
	for (const fail of [
		'key',
		'duplicate',
		'ambiguity',
		'evidence',
		'editorial',
		'proof',
		'timeout'
	]) {
		const { call } = reviewRevision(fail);
		expect((await checkedRevisions([item], [proposal], call)).size).toBe(0);
	}
});

test('a challenged key, missing review or duplicate problem is never sent for an optional rewrite', async () => {
	for (const checks of [
		[proposal, proposal],
		...(['answer', 'incomplete', 'none'] as const).map((issue) => [{ ...proposal, issue }])
	]) {
		const { call, stages } = reviewRevision();
		expect((await checkedRevisions([item], checks, call)).size).toBe(0);
		expect(stages).toEqual([]);
	}
});

test('proof can use the full server excerpt even when a generated quotation would be shorter', async () => {
	const longer = {
		...item,
		sourceCitations: [{ ...item.sourceCitations![0], quote: quote.repeat(15) }]
	};
	const result = await checkedSuggestions([longer], [proposal], async () =>
		response({ decisions: [decision] })
	);
	expect(result.get(item.topicId)).toEqual(replacement);
});

test('recommendations respect the strength of the deciding passage even when a reader approves', async () => {
	const caution = {
		...item,
		stem: 'Which measurement is indicated for this pattern?',
		sourceCitations: [
			{
				...item.sourceCitations![0],
				quote: 'This test may be considered. A repeat visit is required.',
				anchor: 'This test may be considered.'
			}
		]
	};
	expect(wordingConcern(caution)?.issue).toBe('unsupported');
	expect(
		wordingConcern({ ...caution, stem: 'Which measurement may be indicated for this pattern?' })
	).toBeUndefined();
	expect(
		wordingConcern({
			...caution,
			sourceCitations: [{ ...caution.sourceCitations[0], anchor: 'A repeat visit is required.' }]
		})
	).toBeUndefined();
	const label = solverChoices(caution).find((o) => o.text === '2 D')!.id;
	const keep = {
		...audit,
		bestAnswer: label,
		acceptableAnswers: [label],
		rationaleTeaches: true,
		verdict: 'keep'
	};
	const [result] = await inspectDrafts([caution], async () => response({ checks: [keep] }));
	expect(result.issue).toBe('unsupported');
	expect(result.replacement).toBeUndefined();
});

test('broad options, attribution shortcuts and appearance in the bank require review', () => {
	const bundle = {
		...item,
		options: ['Multiple screening tests', 'Pressure', 'Pupil size', 'Acuity'],
		correctAnswers: ['Multiple screening tests']
	};
	expect(wordingConcern(bundle)?.issue).toBe('choices');
	expect(
		wordingConcern({
			...bundle,
			options: [...bundle.options.slice(0, 3), 'A comprehensive evaluation']
		})
	).toBeUndefined();
	const indirect = { ...item, rationale: 'This is listed among the shorter focal lengths.' };
	expect(wordingConcern(indirect)?.issue).toBe('wording');
	expect(
		reviewFlags([item, bundle, indirect, { ...item, duplicateRisk: 'medium' }, item], [2, 4])
	).toEqual([1, 2, 3, 4]);
});

test('restating the subject or relying on a missing mention is different from a supported exclusion', () => {
	const repeated = {
		...item,
		stem: 'Which corneal edema cause is most commonly associated with corneal edema?'
	};
	const absent = {
		...item,
		rationale: 'Another lens type is not given as the cause of this shift.'
	};
	const control = {
		...item,
		stem: 'How does corneal edema affect the corneal power measurement?',
		rationale: 'A positive power gives a positive reciprocal. A negative result has the wrong sign.'
	};
	expect(wordingConcern(repeated)?.issue).toBe('wording');
	expect(wordingConcern(absent)?.issue).toBe('unsupported');
	expect(
		wordingConcern({ ...item, rationale: 'The second test is not on that list.' })?.issue
	).toBe('unsupported');
	expect(
		wordingConcern({ ...item, rationale: 'The listed alternative requires a negative power.' })
			?.issue
	).toBe('wording');
	expect(wordingConcern(control)).toBeUndefined();
	expect(reviewFlags([repeated, control, absent])).toEqual([0, 2]);
});

test('the v38 editor must name a finding and confirm exactly one defensible option', async () => {
	const row = {
		id: item.topicId,
		decisiveFact: 'Power equals the reciprocal of focal length.',
		answers: [answer],
		issue: 'none',
		reason: '',
		replacement: ''
	};
	const inspect = async (checks: unknown[]) =>
		(
			await inspectDrafts(
				[item],
				async (request) => {
					expect(request.stage).toBe('review');
					const [sent] = JSON.parse(request.prompt);
					expect(sent.options).toEqual(solverChoices(item));
					expect(sent.key).toBeUndefined();
					expect(sent.correctAnswers).toBeUndefined();
					return response({ checks });
				},
				true
			)
		)[0];
	expect((await inspect([row])).issue).toBe('none');
	expect((await inspect([row, row])).issue).toBe('incomplete');
	expect((await inspect([{ ...row, decisiveFact: ' ' }])).issue).toBe('incomplete');
	const wrong = solverChoices(item).find((o) => o.id !== answer)!.id;
	for (const answers of [[], [wrong], [answer, wrong]]) {
		expect((await inspect([{ ...row, answers }])).issue).toBe('answer');
	}
	const reason = 'Two of the options describe the same measurement.';
	expect(await inspect([{ ...row, issue: 'answer', reason, replacement }])).toEqual({
		id: item.topicId,
		issue: 'answer',
		note: reason
	});
	expect(await inspect([{ ...row, issue: 'teaching', reason: audit.why, replacement }])).toEqual(
		proposal
	);
	expect((await inspect([{ ...row, issue: 'reject', replacement }])).replacement).toBe('');
});

test('majority-word shortcuts fail before drafting and are flagged after editing', () => {
	const options = [
		'Rapid, painless loss in both eyes',
		'Rapid, painless loss in one eye',
		'Rapid, painful loss in one eye',
		'Gradual, painless loss in one eye'
	];
	const q = { ...item, options, correctAnswers: [options[1]] };
	expect(itemWritingIssues({ ...q, answerIndex: 1 }).join(' ')).toContain('most frequent');
	expect(wordingConcern(q)?.issue).toBe('choices');
	expect(reviewFlags([q])).toEqual([0]);
	expect(wordingConcern({ ...q, correctAnswers: [options[3]] })).toBeUndefined();
	const ordinary = ['Red and white', 'Red and blue', 'Black and white', 'Black and blue'];
	expect(
		wordingConcern({ ...q, options: ordinary, correctAnswers: [ordinary[0]] })
	).toBeUndefined();
});

test('a calculation still needs evidence for a named finding inferred from a code', () => {
	const trial = (stem: string, quote: string) => ({
		...item,
		stem,
		sourceCitations: [{ ...item.sourceCitations![0], quote }]
	});
	const coded = 'Near phoria | 10 BI. Range to blur | 16 BO.';
	const question = 'Which reserve is used for this exophoria?';
	expect(wordingConcern(trial(question, coded))?.note).toContain('exophoria');
	expect(wordingConcern(trial(question, coded + ' Compare exophthalmos.'))?.issue).toBe(
		'unsupported'
	);
	expect(
		wordingConcern(trial(question, coded + ' For an exo, use the stated range.'))
	).toBeUndefined();
	expect(wordingConcern(trial(question, coded + ' Exophoria at near.'))).toBeUndefined();
	expect(
		wordingConcern(trial('For a near phoria of 10 BI, which range is used?', coded))
	).toBeUndefined();
	expect(
		wordingConcern(trial('Which value describes the esotropia?', coded + ' Esophoria at near.'))
			?.issue
	).toBe('unsupported');
});

test('numeric options need a unit and illustrative measurements need context', () => {
	const q = {
		...item,
		stem: 'What prism value follows from the calculation?',
		options: ['−1.00', '0', '+1.00', '2.50'],
		correctAnswers: ['+1.00']
	};
	expect(wordingConcern(q)?.note).toContain('unit');
	for (const unit of ['Δ', 'prism diopters']) {
		expect(
			wordingConcern({ ...q, stem: 'What prism value in ' + unit + ' is required?' })
		).toBeUndefined();
	}
	expect(wordingConcern({ ...q, stem: 'How many readings were taken?' })).toBeUndefined();
	const formula = {
		...item,
		stem: 'Which variable is used in the formula?',
		options: ['Power', 'Angle', 'Area', 'Height'],
		correctAnswers: ['Power'],
		rationale: 'The original calculation uses the power of 8 to find a value of 12.'
	};
	expect(wordingConcern(formula)?.note).toContain('introduces numbers');
	expect(
		wordingConcern({ ...formula, rationale: 'For example, ' + formula.rationale })
	).toBeUndefined();
	expect(wordingConcern({ ...formula, stem: formula.stem + ' The power is 8.' })).toBeUndefined();
});
