import { courseMatcher } from '../src/convex/questionStudio/courseCoverage';
import { selectionRisks } from '../src/convex/questionStudio/inventory';
import { describe, expect, test } from 'bun:test';
import type { Id } from '../src/convex/_generated/dataModel';
import {
	duplicateScorer,
	matchesObjective,
	scoreDuplicateRisk
} from '../src/convex/questionStudio/duplicates';
import type { CandidateQuestion } from '../src/convex/questionStudio/shared';

function candidate(stem: string, correctAnswer: string, rationale: string): CandidateQuestion {
	return {
		type: 'multiple_choice',
		stem,
		options: [correctAnswer, 'Distractor A', 'Distractor B', 'Distractor C'],
		correctAnswers: [correctAnswer],
		rationale,
		reasoningOrder: 'first',
		topicId: 'chromatic-aberration',
		topicTitle: 'Chromatic aberration',
		sourcePageNumbers: [1],
		duplicateRisk: 'low',
		similarQuestionIds: [],
		metadata: {
			model: 'openai/gpt-5.6-luna',
			sourceDocumentId: 'document-id' as Id<'contentLib'>
		}
	};
}

describe('Question Studio current-run duplicate scoring', () => {
	test('rejects paraphrases that test the same calculation and answer', () => {
		const first = candidate(
			'In the Emsley model eye, what longitudinal ocular chromatic aberration is expected when total ocular power is +60 D and the Abbe value is 54.7?',
			'Approximately +1.10 D',
			'Longitudinal chromatic aberration is F divided by V, so 60 divided by 54.7 is approximately +1.10 D.'
		);
		const paraphrase = candidate(
			'Using CA = F/V, which ocular chromatic aberration should be calculated for an Emsley eye with F = +60 D and V = 54.7?',
			'Approximately +1.10 D',
			'Dividing the 60 D eye power by the 54.7 Abbe value gives a dioptric chromatic aberration near +1.10 D.'
		);

		expect(scoreDuplicateRisk(paraphrase, [], [first]).risk).toBe('high');
	});

	test('does not reject an unrelated concept merely because the answer text matches', () => {
		const first = candidate(
			'Which value is the calculated longitudinal chromatic aberration of the Emsley model eye?',
			'Approximately +1.10 D',
			'The value follows from ocular power divided by the Abbe value.'
		);
		const unrelated = candidate(
			'Which spectacle prescription best corrects the refractive error described in this clinical case?',
			'Approximately +1.10 D',
			'The prescription is selected from the measured spherical refractive error in the case.'
		);

		expect(scoreDuplicateRisk(unrelated, [], [first]).risk).toBe('low');
	});
});

test('a batch reuses text but checks each new candidate and objective against the current inventory', () => {
	const a = candidate('What is the angle?', '20 degrees', 'Measure the angle in degrees.');
	const b = candidate('Name the scale', 'Prism', 'Name the scale used to quantify displacement.');
	const pending = [b];
	const score = duplicateScorer();
	expect(score(a, [], pending).risk).toBe('low');
	pending.push({ ...a });
	expect(score(a, [], pending).risk).toBe('high');
	expect(score(a, [], []).risk).toBe('low');
	expect(matchesObjective([a.stem])('<p>What is the angle?</p>')).toBe(true);
	expect(matchesObjective([a.stem])(b.stem)).toBe(false);
});

test('a shared clue reinforced in both explanations prompts comparison across differently worded cases', () => {
	const a = candidate(
		'After the blue panel breaks, where can ink from a leaking cartridge collect?',
		'In the lower compartment',
		'The leaking cartridge drips into the lower compartment rather than onto the roller.'
	);
	const b = candidate(
		'Where does liquid often accumulate in a red printer with a leaking cartridge?',
		'Lower compartment',
		'In this design the lower compartment catches liquid when a leaking cartridge overflows.'
	);
	expect(scoreDuplicateRisk(a, [], [b]).risk).toBe('medium');
	expect(scoreDuplicateRisk(b, [], [a]).risk).toBe('medium');
	expect(scoreDuplicateRisk(a, [], [{ ...b, rationale: 'This part is on the bottom.' }]).risk).toBe(
		'low'
	);
	const other = {
		_id: 'other' as Id<'question'>,
		courseModule: 'Other',
		status: 'draft',
		stem: a.stem,
		options: [],
		correctAnswers: a.correctAnswers,
		rationale: a.rationale
	};
	expect(courseMatcher([other])(b)[0]?.risk).toBe('medium');
	expect(courseMatcher([{ ...other, stem: 'Which image shows a leaking cartridge?' }])(b)).toEqual(
		[]
	);
	const inventory = {
		existingQuestions: [],
		pendingCandidates: [],
		courseQuestions: [],
		assignedPages: [],
		openCount: 0,
		moduleCount: 0,
		relatedCount: 0,
		relatedLimited: false,
		reservedObjectives: [],
		questions: [],
		nextOrder: 0
	};
	for (const picks of [
		[
			{ index: 2, candidate: a },
			{ index: 7, candidate: b }
		],
		[
			{ index: 7, candidate: b },
			{ index: 2, candidate: a }
		]
	]) {
		expect(selectionRisks(inventory, picks)).toEqual({ high: [], medium: [7], limited: false });
	}
	expect(
		selectionRisks(inventory, [
			{ index: 2, candidate: a },
			{ index: 7, candidate: a }
		]).high
	).toEqual([7]);
});

test('reversed comparisons sharing a cited passage and reasoning are advisory', () => {
	const fast = candidate(
		'Why does a rapid change in chamber pressure exceed the piston range?',
		'The piston needs time to move.',
		'A sudden step leaves insufficient time for the spring to reset. A leaking valve is a separate failure.'
	);
	const slow = candidate(
		'The chamber pressure rises slowly. What can preserve the original piston range for the instrument?',
		'A spring adjustment',
		'Slow loading allows the spring to reset before motion stops. A sudden step leaves insufficient time for adjustment even if the seal is good.'
	);
	slow.sourcePageNumbers = [1, 2];
	const score = scoreDuplicateRisk(slow, [], [fast]);
	expect(score.risk).toBe('medium');
	const saved = {
		_id: 'previous' as Id<'question'>,
		...fast,
		status: 'published',
		sourceDocumentId: fast.metadata.sourceDocumentId
	};
	expect(scoreDuplicateRisk(slow, [saved])).toEqual({
		risk: 'medium',
		similarQuestionIds: [saved._id]
	});
	for (const other of [
		{ ...saved, sourcePageNumbers: [3] },
		{ ...saved, sourceDocumentId: 'another' as Id<'contentLib'> },
		{ ...saved, stem: 'Which experiment demonstrates the change?' },
		{ ...saved, rationale: 'A spring can reset during the wait.' },
		{
			...saved,
			stem: fast.stem + ' A sudden step leaves insufficient time for the spring to reset.'
		}
	])
		expect(scoreDuplicateRisk(slow, [other]).risk).toBe('low');
});
