<script lang="ts" module>
	import type { ShowcaseMeta } from '../showcases';

	export const meta: ShowcaseMeta = {
		title: 'Grade calculator',
		summary: 'Course picker: a term switch over a list of that term’s courses.',
		updated: '2026-11-30',
		sources: ['src/lib/grade-calculator/CoursePicker.svelte', 'src/lib/grade-calculator/catalog.ts']
	};
</script>

<script lang="ts">
	import CoursePicker from '#lib/grade-calculator/CoursePicker.svelte';
	import type { CalculatorCourse } from '#lib/grade-calculator/runtime.js';
	import ShowcaseSection from '../ShowcaseSection.svelte';

	function course(code: string, name: string, termLabel: string): CalculatorCourse {
		return {
			_id: `${termLabel}-${code}`,
			name,
			slug: code,
			code,
			description: 'Points-based course across quizzes, exams and a final.',
			institution: null,
			sourceDocument: null,
			status: 'active',
			termLabel,
			instructor: null,
			entryCount: 3,
			trackedItemCount: 12,
			entries: [],
			ruleset: null
		};
	}

	const courses = [
		course('OPT.6163', 'Healthcare Systems and Epidemiology', 'Fall 2026'),
		course('OPT.6153', 'Binocular and Perceptual Disorders', 'Fall 2026'),
		course('OPT.6182', 'Systemic Disease', 'Fall 2026'),
		course('OPT.5203', 'Ocular Pharmacology', 'Spring 2026'),
		course('OPT.5233', 'Pediatrics', 'Spring 2026')
	];

	let selectedId = $state('');
	let singleId = $state('');
	const fall = courses.filter((c) => c.termLabel === 'Fall 2026');
	const selected = $derived(courses.find((c) => c._id === selectedId) ?? courses[1]);
	const single = $derived(fall.find((c) => c._id === singleId) ?? null);
</script>

<ShowcaseSection
	title="Two terms"
	note="Newest term first; switching terms selects its first course."
>
	<div class="flex max-w-md flex-col gap-4">
		<CoursePicker {courses} selectedCourse={selected} onSelect={(id) => (selectedId = id)} />
	</div>
</ShowcaseSection>

<ShowcaseSection
	title="One term, nothing selected"
	note="The term switch hides with a single term."
>
	<div class="flex max-w-md flex-col gap-4">
		<CoursePicker courses={fall} selectedCourse={single} onSelect={(id) => (singleId = id)} />
	</div>
</ShowcaseSection>
