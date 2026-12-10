import type { Id } from '../../../convex/_generated/dataModel';
import type { RecentAttempt } from '#lib/components/test-builder/RecentTests.svelte';
import type {
	BuilderInput,
	PoolSummary,
	QuestionTypeKey,
	SourceFilter
} from '#lib/components/test-builder/testBuilder.svelte.js';

const tag = (id: string, name: string, color: string) => ({
	_id: id as Id<'tags'>,
	name,
	color
});

const quiz4 = tag('t-quiz4', 'Quiz 4', '#ff627d');
const quiz5 = tag('t-quiz5', 'Quiz 5', '#00bafe');
const midterm = tag('t-midterm', 'Midterm', '#fcb700');
const final = tag('t-final', 'Final', '#00d3bb');

// A made-up optometry course: question totals, what's been answered, and flags.
const rows = [
	['m1', '👁️', 'Anterior uveitis', 42, 30, 3, [quiz4, midterm, final]],
	['m2', '🩸', 'Diabetic retinopathy', 56, 56, 6, [quiz4, midterm, final]],
	['m3', '🌀', 'Open-angle glaucoma', 64, 20, 2, [midterm, final]],
	['m4', '⚡', 'Angle-closure glaucoma', 38, 0, 0, [midterm, final]],
	['m5', '🧠', 'Optic neuropathies', 47, 12, 4, [quiz5, final]],
	['m6', '🔴', 'Retinal vascular occlusions', 51, 51, 1, [quiz4, final]],
	['m7', '🔬', 'Cataract and lens', 33, 33, 0, [quiz5, final]],
	['m8', '🧿', 'Cornea and external disease', 59, 10, 5, [quiz5, final]],
	['m9', '💊', 'Ocular pharmacology', 28, 0, 2, [final]]
] as const;

const modules = rows.map(([id, emoji, title, questionCount, interacted, flagged, tags]) => ({
	_id: id as Id<'module'>,
	emoji,
	title,
	questionCount,
	tags: [...tags],
	progress: { interacted, flagged }
}));

export const fixtureInput: BuilderInput = {
	modules,
	tagCollections: [quiz4, quiz5, midterm, final].map((t) => ({
		...t,
		moduleIds: modules.filter((m) => m.tags.some((x) => x._id === t._id)).map((m) => m._id)
	})),
	maxQuestions: 100
};

const TYPE_SHARE: Record<QuestionTypeKey, number> = {
	multiple_choice: 0.7,
	fill_in_the_blank: 0.2,
	matching: 0.1
};

export function fixtureSummary(
	moduleIds: Id<'module'>[],
	source: SourceFilter,
	types: QuestionTypeKey[]
): PoolSummary {
	const picked = modules.filter((m) => moduleIds.includes(m._id));
	const countFor = (s: SourceFilter, type: QuestionTypeKey) =>
		picked.reduce((sum, m) => {
			const base =
				s === 'all'
					? m.questionCount
					: s === 'flagged'
						? m.progress.flagged
						: m.questionCount - m.progress.interacted;
			return sum + Math.round(base * TYPE_SHARE[type]);
		}, 0);
	const total = (s: SourceFilter) => types.reduce((sum, type) => sum + countFor(s, type), 0);
	return {
		totalEligible: total(source),
		byType: types.map((type) => ({ questionType: type, count: countFor(source, type) })),
		bySource: { all: total('all'), flagged: total('flagged'), incomplete: total('incomplete') }
	};
}

const day = 24 * 60 * 60 * 1000;
const now = Date.UTC(2026, 11, 9, 15);
const quizConfig = {
	moduleIds: fixtureInput.tagCollections[0].moduleIds,
	questionCountRequested: 25,
	questionCountActual: 25,
	sourceFilter: 'all' as const,
	shuffleQuestions: true,
	shuffleOptions: true,
	timeLimitSec: 20 * 60,
	passThresholdPct: 70
};

export const fixtureAttempts: RecentAttempt[] = [
	{
		_id: 'a1',
		status: 'in_progress',
		startedAt: now,
		href: '#',
		configSnapshot: {
			...quizConfig,
			moduleIds: fixtureInput.tagCollections[2].moduleIds,
			questionCountRequested: 40,
			questionCountActual: 40
		},
		progressCounters: { answeredCount: 17 }
	},
	{
		_id: 'a2',
		status: 'submitted',
		startedAt: now - 3 * day,
		href: '#',
		configSnapshot: quizConfig,
		resultSummary: { scorePct: 84, passed: true }
	},
	{
		_id: 'a3',
		status: 'submitted',
		startedAt: now - 6 * day,
		href: '#',
		configSnapshot: {
			...quizConfig,
			moduleIds: modules.map((m) => m._id),
			sourceFilter: 'flagged',
			questionCountRequested: 15,
			questionCountActual: 15,
			timeLimitSec: undefined
		},
		resultSummary: { scorePct: 60, passed: false }
	}
];
