import { describe, expect, test } from 'bun:test';
import { paginate } from '#lib/print/paginate.js';
import { keySummary, letter, toPrintItem, type SourceQuestion } from '#lib/print/questions.js';
import { mainBlocks } from '#lib/print/layout.js';
import { defaultPrintSettings, printFileName } from '#lib/print/settings.js';
import { canShuffleChoices, versionItems } from '#lib/print/versions.js';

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

describe('versions', () => {
	const options = ['One', 'Two', 'Three', 'Four', 'Five'].map((text, i) => ({
		id: String.fromCharCode(97 + i),
		text
	}));
	const items = Array.from({ length: 12 }, (_, i) =>
		toPrintItem(question({ _id: `q${i}`, options }), i)
	);
	const signature = (list: typeof items) =>
		list.map((item) => `${item.id}:${item.choices.map((choice) => choice.id).join('')}`);

	test('version A keeps the saved order', () => {
		expect(versionItems(items, 0, 'doc', true)).toBe(items);
	});

	test('other versions shuffle deterministically and renumber', () => {
		const b = versionItems(items, 1, 'doc', true);
		expect(signature(b)).toEqual(signature(versionItems(items, 1, 'doc', true)));
		expect(signature(b)).not.toEqual(signature(items));
		expect(signature(b)).not.toEqual(signature(versionItems(items, 2, 'doc', true)));
		expect(b.map((item) => item.number)).toEqual(items.map((_, i) => i + 1));
		for (const item of b) {
			expect(item.choices.map((choice) => choice.letter)).toEqual(['A', 'B', 'C', 'D', 'E']);
			expect(item.choices.find((choice) => choice.correct)?.id).toBe('b');
		}
	});

	test('choices stay put when shuffling is off', () => {
		for (const item of versionItems(items, 1, 'doc', false)) {
			expect(item.choices.map((choice) => choice.id).join('')).toBe('abcde');
		}
	});

	test('anchored choices and true/false never shuffle', () => {
		const anchored = toPrintItem(
			question({ options: [...options.slice(0, 3), { id: 'z', text: 'All of the above' }] }),
			0
		);
		const both = toPrintItem(
			question({ options: [...options.slice(0, 2), { id: 'z', text: 'A and B' }] }),
			0
		);
		const trueFalse = toPrintItem(
			question({
				type: 'true_false',
				options: [
					{ id: 'a', text: 'True' },
					{ id: 'b', text: 'False' }
				],
				correctAnswers: ['a']
			}),
			0
		);
		expect(canShuffleChoices(items[0])).toBe(true);
		expect([anchored, both, trueFalse].map(canShuffleChoices)).toEqual([false, false, false]);
	});

	test('file names carry the version and view', () => {
		expect(printFileName('Midterm', 'test', 'B')).toBe('Midterm – Version B');
		expect(printFileName('Midterm', 'key', 'B')).toBe('Midterm – Version B – Answer key');
		expect(printFileName(' ', 'study')).toBe('Questions – Study guide');
	});
});
