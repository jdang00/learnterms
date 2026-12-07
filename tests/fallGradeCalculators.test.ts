import { describe, expect, test } from 'bun:test';
import { fallCourses, fallRulesets } from '../src/convex/gradeCalculatorFall2026';
import {
	calculateCourseSummary,
	expandCourseEntries,
	toggleExemptValue,
	type CalculatorCourse
} from '../src/lib/grade-calculator/runtime';
import { systemicCourseWithSavedQuizTotal } from '../src/lib/grade-calculator/courseCompatibility';
import { remainingGradeTargets } from '../src/lib/grade-calculator/targets';
import { groupCoursesByTerm } from '../src/lib/grade-calculator/catalog';

function catalogCourse(code: string): CalculatorCourse {
	const course = fallCourses.find((row) => row.code === code)!;
	const ruleset = fallRulesets.find((row) => row.slug === course.rulesetSlug)!;
	return {
		...course,
		_id: code,
		slug: code,
		instructor: null,
		entryCount: course.entries.length,
		trackedItemCount: 0,
		ruleset: { ...ruleset, _id: ruleset.slug, passingPercentage: ruleset.passingPercentage! }
	};
}

function allStandardScores(course: CalculatorCourse, percent = 100) {
	return Object.fromEntries(
		expandCourseEntries(course)
			.flatMap((group) => group.items)
			.filter((item) => item.contributionType === 'standard' && item.inputType !== 'attendance')
			.map((item) => [item.key, String((percent * (item.pointsPossible ?? 100)) / 100)])
	);
}

describe('Fall 2026 syllabus calculators', () => {
	test('offers exactly the five selected enrolled courses', () => {
		expect(fallCourses.map((c) => c.code)).toEqual([
			'OPT.6153',
			'OPT.6163',
			'OPT.6173',
			'OPT.6182',
			'OPT.6283'
		]);
	});
	test('Retina counts 20 quizzes, ten skills and the 40-point case across 590 points', () => {
		const course = catalogCourse('OPT.6173');
		const inputs = {
			...allStandardScores(course),
			'quizzes::1': '0',
			'quizzes::2': '1.5',
			'skills::3': '0',
			'skills::11': '3',
			'extra-credit': '5'
		};
		const summary = calculateCourseSummary(course, inputs);
		expect([summary.earnedPoints, summary.totalKnownPossible, summary.bonusPoints]).toEqual([
			589, 590, 5
		]);
	});
	test('Retina counts early exercise grades and keeps only the best ten once an eleventh is entered', () => {
		const course = catalogCourse('OPT.6173');
		const inputs: Record<string, string> = {};
		for (let i = 1; i <= 5; i++) inputs['skills::' + i] = '5';
		expect(calculateCourseSummary(course, inputs)).toMatchObject({
			earnedPoints: 25,
			enteredPossible: 25,
			currentPercentage: 100
		});
		inputs['skills::6'] = '0';
		expect(calculateCourseSummary(course, inputs).currentPercentage).toBeCloseTo((100 * 25) / 30);
		for (let i = 7; i <= 11; i++) inputs['skills::' + i] = '5';
		expect(calculateCourseSummary(course, inputs)).toMatchObject({
			earnedPoints: 50,
			enteredPossible: 50,
			currentPercentage: 100,
			totalKnownPossible: 590
		});
	});
	describe('Retina exemptions', () => {
		const course = catalogCourse('OPT.6173');
		const exempt = toggleExemptValue('');

		// 20 quizzes (one low), ten exercises, five exempt exercises, final still blank.
		function retinaInputs(lastQuiz: string) {
			const inputs: Record<string, string> = {
				...allStandardScores(course),
				'quizzes::1': '0.5',
				'quizzes::21': lastQuiz,
				final: ''
			};
			for (let i = 11; i <= 15; i++) inputs[`skills::${i}`] = exempt;
			return inputs;
		}
		function neededForA(inputs: Record<string, string>) {
			return remainingGradeTargets(course, inputs, calculateCourseSummary(course, inputs)).find(
				(target) => target.label === 'A'
			)!.neededPercent;
		}

		test('an exempt quiz never displaces a low real quiz', () => {
			const inputs = retinaInputs(exempt);
			expect(calculateCourseSummary(course, inputs)).toMatchObject({
				earnedPoints: 438,
				enteredPossible: 440,
				totalKnownPossible: 590,
				enteredItemCount: 36,
				totalItemCount: 38
			});
			// Only the final can move: 531 - 438 = 93 of 150 points.
			expect(neededForA(inputs)).toBe(62);
			for (const final of [0, 50, 93, 150]) {
				const summary = calculateCourseSummary(course, { ...inputs, final: String(final) });
				expect(summary.totalKnownPossible).toBe(590);
				expect(summary.projectedPercentage).toBeCloseTo((100 * (438 + final)) / 590);
				expect(summary.currentPercentage).toBeCloseTo((100 * (438 + final)) / 590);
			}
		});
		test('a blank quiz is still projected and can displace the low quiz', () => {
			const inputs = retinaInputs('');
			expect(neededForA(inputs)).toBe(61.4);
			expect(
				calculateCourseSummary(course, { ...inputs, 'quizzes::21': '2.5', final: '150' })
					.projectedPercentage
			).toBe(100);
		});
		test('a posted zero can be dropped, but counts when another quiz is exempt', () => {
			const full = { ...allStandardScores(course), 'quizzes::1': '0' };
			expect(calculateCourseSummary(course, full).earnedPoints).toBe(590);
			for (const key of ['quizzes::2', 'quizzes::21']) {
				expect(calculateCourseSummary(course, { ...full, [key]: exempt })).toMatchObject({
					earnedPoints: 587.5,
					enteredPossible: 590,
					totalKnownPossible: 590
				});
			}
		});
		test('early grades keep their own denominator', () => {
			expect(
				calculateCourseSummary(course, {
					'quizzes::1': '0',
					'quizzes::2': '2.5',
					'quizzes::3': exempt
				})
			).toMatchObject({ earnedPoints: 2.5, enteredPossible: 5, totalKnownPossible: 590 });
		});
		test('marks past the drop limit and in no-drop groups act as blanks', () => {
			for (const key of ['quizzes::20', 'unit-exams::1', 'final']) {
				const marked = { ...retinaInputs(exempt), [key]: exempt };
				// Quiz 20 takes the one slot, so the mark on quiz 21 is the extra.
				const blankKey = key === 'quizzes::20' ? 'quizzes::21' : key;
				const blank = { ...marked, [blankKey]: '' };
				expect(calculateCourseSummary(course, marked)).toEqual(
					calculateCourseSummary(course, blank)
				);
				expect(neededForA(marked)).toBe(neededForA(blank));
			}
		});
		test('undo restores the earlier score or blank', () => {
			expect(toggleExemptValue(toggleExemptValue('1.5'))).toBe('1.5');
			expect(toggleExemptValue(exempt)).toBe('');
		});
	});
	test('Systemic uses Blackboard quiz fields and retains older saved totals until all three are entered', () => {
		const course = catalogCourse('OPT.6182');
		const quizItems = expandCourseEntries(course)
			.filter(({ entry }) => entry.category === 'quiz')
			.flatMap(({ items }) => items.map(({ label, pointsPossible }) => [label, pointsPossible]));
		expect(quizItems).toEqual([
			['Quiz 1', 14],
			['Quiz 2', 15],
			['Quiz 3', 21]
		]);
		const oldInputs = { 'tests::1': '84', 'tests::2': '95', quizzes: '46' };
		const oneQuiz = { ...oldInputs, 'quiz-1': '15' };
		const allQuizzes = { ...oneQuiz, 'quiz-2': '12', 'quiz-3': '19' };
		for (const inputs of [oldInputs, oneQuiz, allQuizzes]) {
			const scoringCourse = systemicCourseWithSavedQuizTotal(course, inputs);
			const summary = calculateCourseSummary(scoringCourse, inputs);
			expect(summary).toMatchObject({
				earnedPoints: 225,
				enteredPossible: 250,
				totalKnownPossible: 400
			});
			expect(remainingGradeTargets(scoringCourse, inputs, summary)[0].neededPercent).toBe(88.7);
		}
		expect(systemicCourseWithSavedQuizTotal(course, allQuizzes)).toBe(course);
	});
	test('Systemic Disease awards the letter at the fixed point boundary and caps the bonus', () => {
		const course = catalogCourse('OPT.6182');
		for (const [total, letter] of [
			[357.99, 'B'],
			[358, 'A'],
			[318, 'B'],
			[278, 'C'],
			[277.99, 'F']
		] as const) {
			const inputs = {
				...allStandardScores(course),
				final: String(total - 250 - 15),
				'bonus-paper': '20'
			};
			const summary = calculateCourseSummary(course, inputs);
			expect(summary.projectedLetter).toBe(letter);
			expect(summary.totalKnownPossible).toBe(400);
			expect(summary.bonusPoints).toBe(15);
		}
	});
	test('Healthcare drops two, applies attendance after computing the percentage and never rounds up', () => {
		const course = catalogCourse('OPT.6163');
		const inputs = {
			...allStandardScores(course),
			'quizzes::1': '0',
			'quizzes::2': '4',
			final: '88',
			attendance: '1'
		};
		expect(calculateCourseSummary(course, inputs)).toMatchObject({
			totalKnownPossible: 240,
			earnedPoints: 228,
			currentPercentage: 90,
			currentLetter: 'A'
		});
		expect(calculateCourseSummary(course, { ...inputs, final: '87.999' }).currentLetter).toBe('B');
		expect(
			calculateCourseSummary(course, { final: '100', attendance: '1' }).currentPercentage
		).toBe(95);
	});
	test('what-if grades reconsider which quizzes drop when blanks are filled', () => {
		const course = catalogCourse('OPT.6163');
		const inputs = {
			'quizzes::1': '9',
			'quizzes::2': '10',
			'quizzes::3': '10',
			'quizzes::4': '10',
			'quizzes::5': '9'
		};
		const summary = calculateCourseSummary(course, inputs);
		expect(summary.projectedPercentage).toBe(20);
		const target = remainingGradeTargets(course, inputs, summary).find(
			(target) => target.label === 'A'
		)!;
		const scenarios = allStandardScores(course, target.neededPercent);
		expect(calculateCourseSummary(course, { ...scenarios, ...inputs }).projectedLetter).toBe('A');
		expect(
			calculateCourseSummary(course, {
				...allStandardScores(course, target.neededPercent - 0.1),
				...inputs
			}).projectedLetter
		).toBe('B');
	});
	test('Low Vision counts a missed handout and its unexcused absence once each', () => {
		const course = catalogCourse('OPT.6283');
		const full = allStandardScores(course);
		for (const [missing, absences, grade] of [
			[0, 1, 98],
			[9, 0, 91],
			[10, 0, 85],
			[9, 1, 84],
			[12, 1, 84]
		]) {
			const inputs = {
				...full,
				'missing-handouts': String(missing),
				'unexcused-labs': String(absences)
			};
			expect(calculateCourseSummary(course, inputs)).toMatchObject({
				currentPercentage: grade,
				projectedPercentage: grade
			});
		}
		expect(
			calculateCourseSummary(course, { ...full, midterm: '80', final: '80' }).projectedPercentage
		).toBe(87);
		const partial = { 'lab-handouts': '100', 'missing-handouts': '3' };
		expect(calculateCourseSummary(course, partial).currentPercentage).toBe(97);
		expect(
			remainingGradeTargets(course, partial, calculateCourseSummary(course, partial))[0]
				.neededPercent
		).toBe(91.7);
	});
	test.each([
		['OPT.6153', 89.5, 69.5, 25],
		['OPT.6283', 89.9, 70, 35]
	] as const)('%s uses its own weighted cutoffs', (code, a, c, finalWeight) => {
		const course = catalogCourse(code);
		expect(calculateCourseSummary(course, { final: '100' }).projectedPercentage).toBe(finalWeight);
		expect(calculateCourseSummary(course, allStandardScores(course, a)).currentLetter).toBe('A');
		expect(calculateCourseSummary(course, allStandardScores(course, c)).currentLetter).toBe('C');
		expect(calculateCourseSummary(course, allStandardScores(course, c - 0.001)).currentLetter).toBe(
			'F'
		);
		expect(calculateCourseSummary(course, allStandardScores(course)).totalWeight).toBe(100);
	});
});

describe('groupCoursesByTerm', () => {
	test('orders terms newest first and courses by code', () => {
		const make = (code: string, termLabel: string | null) =>
			({
				...catalogCourse('OPT.6153'),
				_id: `${termLabel}-${code}`,
				code,
				termLabel
			}) as CalculatorCourse;
		const groups = groupCoursesByTerm([
			make('OPT.5233', 'Spring 2026'),
			make('OPT.6182', 'Fall 2026'),
			make('OPT.5203', 'Spring 2026'),
			make('OPT.6153', 'Fall 2026'),
			make('OPT.1000', null)
		]);
		expect(groups.map((g) => g.term)).toEqual(['Fall 2026', 'Spring 2026', 'Other']);
		expect(groups[0].courses.map((c) => c.code)).toEqual(['OPT.6153', 'OPT.6182']);
		expect(groups[1].courses.map((c) => c.code)).toEqual(['OPT.5203', 'OPT.5233']);
	});
});
