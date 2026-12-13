import { test, expect } from 'bun:test';
import { neighborIndexes } from '../src/convex/questionStudio/neighbors';
import { reviewCoverage, coordinatePlan } from '../src/convex/questionStudio/setReview';
import type { QualityCaller } from '../src/convex/questionStudio/quality';
import {
	courseMatcher,
	courseQuestion,
	includeCourseMatches
} from '../src/convex/questionStudio/courseCoverage';
import { decisionFields } from '../src/convex/questions/decisionIndex';
import type { Doc, Id } from '../src/convex/_generated/dataModel';
import type { CandidateQuestion } from '../src/convex/questionStudio/shared';

const explanation =
	'A fixed offset displaces the image by half the angle when distance doubles because angular deviation varies inversely with viewing distance.';
const stem = 'How does doubling viewing distance change the angle for a fixed offset?';
function entry(text = stem, answer = 'It halves', rationale = explanation) {
	return courseQuestion(
		{
			questionId: 'original' as Id<'question'>,
			status: 'published',
			stem: text,
			answer,
			rationale
		},
		'Foundations'
	);
}
function draft(text = stem, key = 'It halves', rationale = explanation): CandidateQuestion {
	return {
		type: 'multiple_choice',
		stem: text,
		correctAnswers: [key],
		options: [key, 'A', 'B', 'C'],
		rationale,
		topicId: 'sample',
		topicTitle: 'Distance',
		sourcePageNumbers: [1],
		duplicateRisk: 'low',
		similarQuestionIds: [],
		metadata: { sourceDocumentId: 'book' as Id<'contentLib'>, model: 'test' }
	};
}
test('a reused answer and explanation can reveal coverage hidden behind a different stem', () => {
	const match = courseMatcher([entry()]);
	const rephrased = draft(
		'Following the change in working range, how does the measurement respond?',
		'It halves',
		'As before, ' + explanation
	);
	const hits = match(rephrased);
	expect(hits[0]?.risk).toBe('high');
	expect(includeCourseMatches({ risk: 'medium', similarQuestionIds: [] }, hits)).toMatchObject({
		risk: 'high',
		similarQuestionIds: ['original']
	});
	expect(
		match(
			draft(
				'How does the apparent area change when half of a surface is covered?',
				'It halves',
				'An opaque mask obscures one equal portion of the area.'
			)
		)
	).toHaveLength(0);
});
test('a common image prompt, a shared answer and a shared topic alone do not establish a decision', () => {
	const photo = 'What condition is associated with the finding in the image?';
	expect(courseMatcher([entry(photo)])(draft(photo))).toEqual([]);
	expect(
		courseMatcher([entry('Which diagnosis is most likely?', 'A', 'A is correct')])(
			draft('Which diagnosis is most likely?', 'A', 'A is correct')
		)
	).toEqual([]);
	expect(
		courseMatcher([entry()])(
			draft(
				'Which instrument measures distance directly?',
				'Range finder',
				'A range finder reports distance.'
			)
		)
	).toHaveLength(0);
});
test('contrasting keys or mixed signs require inspection without blocking a fresh decision', () => {
	const match = courseMatcher([entry(stem, '+4 D')]);
	const hits = match(draft(stem, '-4 D'));
	expect(hits[0].risk).toBe('medium');
	expect(includeCourseMatches({ risk: 'high', similarQuestionIds: [] }, hits).risk).toBe('high');
	expect(includeCourseMatches({ risk: 'low', similarQuestionIds: [] }, hits).risk).toBe('medium');
});
test('only a compact representation with answer text, never source metadata, is included', () => {
	const q = {
		_id: 'question',
		moduleId: 'module',
		status: 'published',
		stem: '<p>' + stem + '</p>',
		options: [
			{ id: 't', text: '<p>Two</p>' },
			{ id: 'o', text: 'One' }
		],
		correctAnswers: ['o', 't'],
		rationale: 'r'.repeat(800),
		metadata: {
			generation: { objective: 'Evaluate angle', sourceCitations: [{ quote: 'private' }] }
		}
	} as unknown as Doc<'question'>;
	const row = decisionFields(q);
	expect(row).toMatchObject({ stem, answer: 'One / Two', objective: 'Evaluate angle' });
	expect(row.rationale).toHaveLength(480);
	expect(JSON.stringify(row)).not.toContain('private');
	expect(row).not.toHaveProperty('metadata');
});

const commonTopic = 'Calculate lens power and focal distance from the given values';
const rareTopic = 'Determine the vergence at a new reference plane';
const bank = [
	...Array.from({ length: 899 }, (_, i) => commonTopic + ' exercise ' + i),
	'What is the vergence?'
];

test('the closest question for a minority topic survives a crowded 900-item bank', () => {
	const picks = neighborIndexes([commonTopic, rareTopic], bank, 2);
	expect(picks.sort((a, b) => a - b)).toEqual([0, 899]);
	expect(
		neighborIndexes(
			['What are the most common findings for this patient in 2022?'],
			['In 2022, which findings are common for the patient?'],
			10
		)
	).toEqual([]);
	expect(neighborIndexes([rareTopic], ['Vergence', 'Vergence', 'Different colors'], 5)).toEqual([
		0
	]);
	expect(neighborIndexes([rareTopic], bank, 0)).toEqual([]);
});

test('the coordinator and set review only accept references they actually sent', async () => {
	const requests: { id: string; text: string }[][] = [];
	const call: QualityCaller = async ({ prompt }) => {
		const rows: { id: string; text: string }[] = JSON.parse(prompt).bank;
		requests.push(rows);
		const earlier = rows.find((r) => r.text === bank[899])?.id ?? 'absent';
		return {
			object: {
				repeats: [
					{ earlier, later: 'idea1', sharedFact: 'same decision' },
					{ earlier: 'bank898', later: 'idea0', sharedFact: 'not seen' }
				]
			},
			latencyMs: 1,
			inputTokens: 10,
			outputTokens: 10,
			reasoningTokens: 0,
			finishReason: 'end_turn'
		};
	};
	const pool = [commonTopic, rareTopic].map((objective) => ({
		title: 'Optics',
		type: 'learn' as const,
		pages: [1],
		objective
	}));
	expect(await coordinatePlan(pool, bank, call)).toEqual([pool[0]]);
	const questions = pool.map(({ objective }, i) => ({ ...draft(objective), topicId: 'idea' + i }));
	expect(await reviewCoverage(questions, bank, call)).toEqual([
		{ topicId: 'idea1', reason: 'same decision' }
	]);
	expect(requests.map((r) => r.length)).toEqual([45, 96]);
	expect(requests[1]).toContainEqual({ id: 'bank899', text: bank[899] });
	expect(requests[1].find((r) => r.id === 'bank898')).toBeUndefined();
});
