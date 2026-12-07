import type { SeedCourse, SeedCourseEntry, SeedRuleset } from './gradeCalculatorTypes';

const term = {
	institution: 'NSU Oklahoma College of Optometry',
	termLabel: 'Fall 2026',
	status: 'active'
} as const;

function scale(
	slug: string,
	name: string,
	mode: 'points' | 'weighted',
	thresholds: [number, number, number],
	policies: Partial<SeedRuleset['policies']> = {}
): SeedRuleset {
	return {
		slug,
		name,
		description: name,
		status: 'active',
		calculationMode: mode,
		roundingStrategy: 'none',
		passingPercentage: thresholds[2],
		gradeBands: ['A', 'B', 'C', 'F'].map((label, i) => ({
			id: label.toLowerCase(),
			label,
			minPercentage: thresholds[i] ?? 0
		})),
		policies: {
			allowAttendance: false,
			allowBonus: false,
			allowDrops: false,
			allowReplacements: false,
			...policies
		}
	};
}

const vt = scale(
	'fall-2026-vt',
	'A ≥ 89.5% · B ≥ 79.5% · C ≥ 69.5%',
	'weighted',
	[89.5, 79.5, 69.5]
);
const health = scale(
	'fall-2026-healthcare',
	'A ≥ 90% · B ≥ 80% · C ≥ 70%',
	'points',
	[90, 80, 70],
	{ allowAttendance: true, allowDrops: true }
);
const retina = scale('fall-2026-retina', 'A ≥ 90% · B ≥ 80% · C ≥ 70%', 'points', [90, 80, 70], {
	allowBonus: true,
	allowDrops: true
});
const systemic = scale(
	'fall-2026-systemic',
	'A ≥ 358 pts · B ≥ 318 pts · C ≥ 278 pts',
	'points',
	[89.5, 79.5, 69.5],
	{ allowBonus: true }
);
const lowVision = scale(
	'fall-2026-low-vision',
	'A ≥ 89.90% · B ≥ 79.90% · C ≥ 70.00%',
	'weighted',
	[89.9, 79.9, 70],
	{ allowAttendance: true }
);

export const fallRulesets = [vt, health, retina, systemic, lowVision];

function item(id: string, name: string, category: SeedCourseEntry['category']): SeedCourseEntry {
	return {
		id,
		slug: id,
		name,
		category,
		inputType: 'points',
		aggregation: 'single',
		required: true
	};
}
function points(
	id: string,
	name: string,
	category: SeedCourseEntry['category'],
	pointsPossible: number
): SeedCourseEntry {
	return { ...item(id, name, category), pointsPossible };
}
function weighted(
	id: string,
	name: string,
	category: SeedCourseEntry['category'],
	weight: number
): SeedCourseEntry {
	return { ...item(id, name, category), inputType: 'percentage', weight };
}
function series(
	id: string,
	name: string,
	category: SeedCourseEntry['category'],
	maximum: number,
	quantity: number,
	dropLowestCount = 0
): SeedCourseEntry {
	return {
		...points(id, name, category, maximum),
		aggregation: 'set',
		quantity,
		dropLowestCount,
		...(dropLowestCount ? { rules: { deferDropsUntilOverCapacity: true } } : {})
	};
}

export const systemicQuizDescription =
	'400 regular points. Enter each quiz score as shown in Blackboard; together they are worth 50 points. The optional paper adds up to 15 points. Final letter cutoffs are fixed at 358, 318 and 278 points.';

export const systemicQuizEntries = [
	points('quiz-1', 'Quiz 1', 'quiz', 14),
	points('quiz-2', 'Quiz 2', 'quiz', 15),
	points('quiz-3', 'Quiz 3', 'quiz', 21)
];

export const fallCourses: SeedCourse[] = [
	{
		...term,
		code: 'OPT.6153',
		name: 'Binocular and Perceptual Disorders',
		sourceDocument: 'OPT 6153 Syllabus Fall 2026.docx — Grading Policy / Scale',
		rulesetSlug: vt.slug,
		description:
			'Enter each exam percentage and each category average. In-class assignments include homework and quizzes. Remaining-grade estimates treat entered category averages as final.',
		entries: [
			weighted('in-class', 'In-class assignments', 'assignment', 10),
			weighted('labs', 'Labs', 'lab', 20),
			weighted('vt-evaluation', 'Project I · VT evaluation', 'project', 10),
			weighted('vt-therapies', 'Project II · VT therapies', 'project', 10),
			weighted('midterm', 'Midterm exam', 'exam', 20),
			weighted('oral', 'Lab oral exam', 'exam', 5),
			weighted('final', 'Cumulative final exam', 'exam', 25)
		]
	},
	{
		...term,
		code: 'OPT.6163',
		name: 'Healthcare Systems and Epidemiology',
		sourceDocument: 'Healthcare System and Epidemiology Syllabus_Fall 2026.docx — p. 3',
		rulesetSlug: health.slug,
		description:
			'240 points. The syllabus counts eight of ten quizzes. The posted calendar lists nine. Enter zero for a missed quiz. Late assignments earn zero. Each instructor-assessed guest-lecture absence or 15-minute tardy after the grace period deducts five percentage points.',
		entries: [
			series('quizzes', 'Quiz', 'quiz', 10, 10, 2),
			series('assignments', 'Assignment', 'assignment', 30, 2),
			points('final', 'Final exam', 'exam', 100),
			{
				...item(
					'attendance',
					'Guest-lecture penalties assessed after grace period (count)',
					'attendance'
				),
				required: false,
				inputType: 'attendance',
				rules: { percentagePointPenaltyPerOccurrence: 5 }
			}
		]
	},
	{
		...term,
		code: 'OPT.6173',
		name: 'Ocular Disease III · Vitreous, Retina, and Choroid',
		sourceDocument: 'Retina Syllabus2026.pdf — pp. 4–5',
		rulesetSlug: retina.slug,
		description:
			'590 points. The best 20 of 21 quizzes and 10 of 15 weekly peripheral retina exercises count. Enter each exercise score after the one-point-per-week late deduction. Enter awarded exam extra credit separately.',
		entries: [
			series('quizzes', 'Quiz', 'quiz', 2.5, 21, 1),
			series('skills', 'Weekly peripheral retina exercise', 'lab', 5, 15, 5),
			points('grand-rounds', 'Grand rounds case presentation', 'project', 20),
			points('patient-education', 'Patient education', 'project', 10),
			points('bibliography', 'Bibliography', 'assignment', 10),
			series('unit-exams', 'Unit exam', 'exam', 100, 3),
			points('final', 'Final exam', 'exam', 150),
			{
				...item('extra-credit', 'Awarded exam extra credit', 'exam'),
				contributionType: 'bonus',
				required: false
			}
		]
	},
	{
		...term,
		code: 'OPT.6182',
		name: 'Systemic Disease',
		sourceDocument: 'Systemic Disease Syllabus Fall 2026.docx — p. 4',
		rulesetSlug: systemic.slug,
		description: systemicQuizDescription,
		entries: [
			series('tests', 'Test', 'exam', 100, 2),
			points('final', 'Cumulative final exam', 'exam', 150),
			...systemicQuizEntries,
			{
				...points('bonus-paper', 'Optional bonus paper', 'assignment', 15),
				contributionType: 'bonus',
				required: false,
				rules: { bonusCap: 15 }
			}
		]
	},
	{
		...term,
		code: 'OPT.6283',
		name: 'Vision Rehabilitation (Low Vision)',
		sourceDocument: 'LV Syllabus 2026.docx — Grading Policy / Scale',
		rulesetSlug: lowVision.slug,
		description:
			'Enter exam and proficiency percentages and the lab handout average. The instructor may include attendance and participation in the lab grade. Remaining-grade estimates treat an entered lab average as final.',
		entries: [
			{
				...weighted('midterm', 'Midterm exam', 'exam', 30),
				rules: {
					notes:
						'If the instructor transfers a missed midterm to the final, enter the final percentage in both exam fields. Together they count for 65%.'
				}
			},
			weighted('final', 'Cumulative final exam', 'exam', 35),
			{
				...weighted('lab-handouts', 'Lab handouts', 'lab', 15),
				rules: {
					notes:
						'Use the instructor’s lab average, including any half-credit late work. Apply each missing-handout or absence deduction only once.'
				}
			},
			weighted('proficiency', 'Low vision skills proficiency', 'lab', 20),
			{
				...item('missing-handouts', 'Other missing or incomplete handouts', 'lab'),
				inputType: 'attendance',
				required: false,
				rules: {
					percentagePointPenaltyPerOccurrence: 1,
					includePenaltyCountFrom: 'unexcused-labs',
					penaltyThreshold: { count: 10, percentagePoints: 15 },
					notes:
						'Exclude handouts already counted under unexcused absences. The handout deduction is one percentage point each, or 15 in total for ten or more.'
				}
			},
			{
				...item('unexcused-labs', 'Unexcused lab absences', 'attendance'),
				inputType: 'attendance',
				required: false,
				rules: {
					percentagePointPenaltyPerOccurrence: 1,
					notes:
						'Each absence counts one missed handout and one additional percentage point for attendance.'
				}
			}
		]
	}
];
