import type { CalculatorCourse } from './runtime.js';

export type TermGroup = {
	term: string;
	courses: CalculatorCourse[];
};

const SEASON_ORDER: Record<string, number> = { spring: 1, summer: 2, fall: 3, winter: 4 };
const OTHER_TERM = 'Other';

function termRank(term: string) {
	const match = /^(spring|summer|fall|winter)\s+(\d{4})$/i.exec(term.trim());
	if (!match) return -1;
	return Number(match[2]) * 10 + SEASON_ORDER[match[1].toLowerCase()];
}

/** Groups courses by term, newest term first, courses ordered by code. */
export function groupCoursesByTerm(courses: CalculatorCourse[]): TermGroup[] {
	const byTerm = new Map<string, CalculatorCourse[]>();
	for (const course of courses) {
		const term = course.termLabel?.trim() || OTHER_TERM;
		const list = byTerm.get(term) ?? [];
		list.push(course);
		byTerm.set(term, list);
	}
	return [...byTerm.entries()]
		.map(([term, list]) => ({
			term,
			courses: list.sort((a, b) =>
				(a.code ?? a.name).localeCompare(b.code ?? b.name, undefined, { numeric: true })
			)
		}))
		.sort((a, b) => termRank(b.term) - termRank(a.term) || a.term.localeCompare(b.term));
}
