import type { CalculatorCourse, ItemInputMap } from './runtime.js';

const quizIds = ['quiz-1', 'quiz-2', 'quiz-3'];

function hasScore(value: string | undefined) {
	return !!value?.trim() && Number.isFinite(Number(value));
}

function usesSeparateSystemicQuizzes(course: CalculatorCourse | null) {
	return course?.code === 'OPT.6182' && course.termLabel === 'Fall 2026';
}

export function clearReplacedQuizTotal(course: CalculatorCourse | null, inputs: ItemInputMap) {
	if (usesSeparateSystemicQuizzes(course) && quizIds.every((id) => hasScore(inputs[id])))
		delete inputs.quizzes;
}

// Older browsers saved one total. Preserve it until new quiz scores are entered.
export function systemicCourseWithSavedQuizTotal(
	course: CalculatorCourse | null,
	inputs: ItemInputMap
): CalculatorCourse | null {
	if (!course || !usesSeparateSystemicQuizzes(course) || !hasScore(inputs.quizzes)) return course;
	if (quizIds.every((id) => hasScore(inputs[id]))) return course;
	if (!quizIds.every((id) => course.entries.some((entry) => entry.id === id))) return course;

	return {
		...course,
		entries: course.entries.flatMap((entry) => {
			if (!quizIds.includes(entry.id)) return [entry];
			return entry.id === quizIds[0]
				? [{ ...entry, id: 'quizzes', slug: 'quizzes', pointsPossible: 50 }]
				: [];
		})
	};
}

export function currentGradeNote(course: CalculatorCourse | null) {
	if (!course) return '';

	switch (course.code) {
		case 'OPT.6163':
		case 'OPT.6173':
			return 'Current grade counts entered scores up to each category limit. A lower score drops when a higher one replaces it.';
		case 'OPT.5203':
			return 'Estimation only, within about 0.10 percentage points.';
		case 'OPT.5223':
			return 'Matches the counted Blackboard total from the items included here.';
		case 'OPT.6023':
			return 'Matches the current Blackboard total for posted items; future projections use the estimated remaining point values.';
		case 'OPT.5253':
			return 'Exact based on the Blackboard-style point entries entered here.';
		default:
			return 'Calculated directly from the values entered here.';
	}
}
