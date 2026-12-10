import { describe, expect, test } from 'bun:test';
import { paginate } from '#lib/print/paginate.js';
import { keySummary, letter, toPrintItem, type SourceQuestion } from '#lib/print/questions.js';
import { mainBlocks } from '#lib/print/layout.js';
import { defaultPrintSettings } from '#lib/print/settings.js';

const block = (id: string, height: number, keepWithNext = false) => ({ id, height, keepWithNext });

describe('paginate', () => {
	test('fills a column, then the next page', () => {
		const pages = paginate([block('a', 60), block('b', 30), block('c', 30)], {
			columns: 1,
			height: 100
		});
		expect(pages.map((page) => page.columns)).toEqual([[['a', 'b']], [['c']]]);
	});

	test('moves a stem with its answers and fills columns before pages', () => {
		const pages = paginate(
			[block('a', 50), block('stem', 30, true), block('answers', 40), block('c', 20)],
			{ columns: 2, height: 100 }
		);
		expect(pages).toHaveLength(1);
		expect(pages[0].columns).toEqual([['a'], ['stem', 'answers', 'c']]);
	});

	test('reserves the title on the first page only', () => {
		const pages = paginate([block('a', 80), block('b', 80)], {
			columns: 1,
			height: 100,
			firstPageReserve: 40
		});
		expect(pages.map((page) => page.columns[0])).toEqual([[], ['a'], ['b']]);
	});

	test('breaks a group taller than a page between its blocks', () => {
		const pages = paginate([block('x', 10), block('s', 70, true), block('o', 70)], {
			columns: 1,
			height: 100
		});
		expect(pages.map((page) => page.columns[0])).toEqual([['x'], ['s'], ['o']]);
	});
});

const question = (overrides: Partial<SourceQuestion>): SourceQuestion => ({
	_id: 'q',
	type: 'multiple_choice',
	stem: '<p>Stem</p>',
	options: [
		{ id: 'a', text: 'One' },
		{ id: 'b', text: 'Two' },
		{ id: 'c', text: 'Three' }
	],
	correctAnswers: ['b'],
	rationale: '<p>Why</p>',
	examFindings: [],
	media: [],
	...overrides
});

describe('print items', () => {
	test('letters run past Z', () => {
		expect([0, 25, 26, 27].map(letter)).toEqual(['A', 'Z', 'AA', 'AB']);
	});

	test('keys choices by id or legacy index', () => {
		expect(keySummary(toPrintItem(question({}), 0))).toBe('B');
		expect(keySummary(toPrintItem(question({ correctAnswers: ['0', 'c'] }), 0))).toBe('A, C');
		expect(toPrintItem(question({ correctAnswers: ['0', 'c'] }), 0).kind).toBe('multi');
	});

	test('fill-in answers drop their match mode', () => {
		const item = toPrintItem(
			question({
				type: 'fill_in_the_blank',
				options: [
					{ id: 'a', text: 'exact:trochlear | flags=trim' },
					{ id: 'b', text: 'contains:CN IV' }
				],
				correctAnswers: ['a', 'b']
			}),
			0
		);
		expect(item.fillAnswers).toEqual(['trochlear', 'CN IV']);
		expect(keySummary(item)).toBe('trochlear');
	});

	test('matching keys each prompt to its lettered answer', () => {
		const item = toPrintItem(
			question({
				type: 'matching',
				options: [
					{ id: 'p0', text: 'prompt:One' },
					{ id: 'p1', text: 'prompt:Two' },
					{ id: 'a0', text: 'answer:1' },
					{ id: 'a1', text: 'answer:2' }
				],
				correctAnswers: ['p0::a0', 'p1::a1']
			}),
			0
		);
		const letterOf = (id: string) => item.matching.answers.find((a) => a.id === id)?.letter ?? '';
		expect(item.matching.prompts.map((p) => p.letters[0])).toEqual([
			letterOf('a0'),
			letterOf('a1')
		]);
	});
});

describe('blocks', () => {
	const settings = defaultPrintSettings();
	const items = [toPrintItem(question({}), 0)];

	test('tests hide rationales; keys lead with the answer grid', () => {
		expect(mainBlocks(items, 'test', settings).map((b) => b.id)).toEqual(['q:head', 'q:answers']);
		expect(mainBlocks(items, 'key', settings).map((b) => b.id)).toEqual([
			'keygrid',
			'q:head',
			'q:answers',
			'q:rationale'
		]);
	});

	test('free response prints writing lines on tests and the model answer on keys', () => {
		const fr = [toPrintItem(question({ type: 'free_response', options: [] }), 0)];
		expect(mainBlocks(fr, 'test', settings).map((b) => b.id)).toEqual(['q:head', 'q:answers']);
		expect(mainBlocks(fr, 'study', { ...settings, rationales: false }).map((b) => b.id)).toEqual([
			'q:head',
			'q:rationale'
		]);
	});
});
