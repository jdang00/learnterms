<script lang="ts">
	import { RadioGroup } from 'bits-ui';
	import { SegmentedControl } from '#lib/components/ui/segmented-control/index.js';
	import { cn } from '#lib/utils.js';
	import { groupCoursesByTerm } from './catalog.js';
	import type { CalculatorCourse } from './runtime.js';

	let {
		courses,
		selectedCourse,
		onSelect
	}: {
		courses: CalculatorCourse[];
		selectedCourse: CalculatorCourse | null;
		onSelect: (courseId: string) => void;
	} = $props();

	const groups = $derived(groupCoursesByTerm(courses));
	let term = $derived(
		groups.find((group) => group.courses.some((course) => course._id === selectedCourse?._id))
			?.term ??
			groups[0]?.term ??
			''
	);
	const termCourses = $derived(groups.find((group) => group.term === term)?.courses ?? []);

	function selectTerm(next: string) {
		const first = groups.find((group) => group.term === next)?.courses[0];
		if (first) onSelect(first._id);
	}

	const modeLabel: Record<string, string> = {
		points: 'Points-based.',
		weighted: 'Weighted.',
		percentage: 'Percentage-based.',
		hybrid: 'Hybrid.'
	};
</script>

{#if groups.length > 1}
	<SegmentedControl
		bind:value={term}
		onValueChange={selectTerm}
		options={groups.map((group) => ({ value: group.term, label: group.term }))}
		aria-label="Term"
		track="muted"
		activeVariant="raised"
		class="w-full flex-nowrap"
		itemClass="flex-1"
	/>
{/if}

<RadioGroup.Root
	value={selectedCourse?._id ?? ''}
	onValueChange={onSelect}
	orientation="vertical"
	aria-label="Course"
	class="-mx-2 flex flex-col gap-0.5"
>
	{#each termCourses as course (course._id)}
		{@const active = course._id === selectedCourse?._id}
		<RadioGroup.Item
			value={course._id}
			class={cn(
				'flex w-full items-baseline gap-3 rounded-lg px-2 py-2 text-left text-sm transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring',
				active && 'bg-primary/12 text-primary-ink hover:bg-primary/16'
			)}
		>
			{#if course.code}
				<span
					class={cn(
						'w-16 shrink-0 font-mono text-xs',
						active ? 'text-primary-ink' : 'text-foreground/55'
					)}
				>
					{course.code.replace(/^OPT\./, '')}
				</span>
			{/if}
			<span class={cn('min-w-0 flex-1', active && 'font-semibold')}>{course.name}</span>
		</RadioGroup.Item>
	{/each}
</RadioGroup.Root>

{#if selectedCourse}
	<div class="rounded-2xl bg-muted/60 p-4">
		{#if selectedCourse.code}
			<div class="label-caps text-primary-ink">{selectedCourse.code}</div>
		{/if}
		<h2 class="mt-1 text-lg font-semibold">{selectedCourse.name}</h2>
		{#if selectedCourse.description}
			<p class="mt-2 text-sm leading-6 text-foreground/70">
				{#if selectedCourse.ruleset}
					<strong class="font-semibold text-foreground">
						{modeLabel[selectedCourse.ruleset.calculationMode]}
					</strong>
				{/if}
				{selectedCourse.description}
			</p>
		{/if}
		<div class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-foreground/60">
			{#if selectedCourse.ruleset}
				<span>{selectedCourse.ruleset.name}</span>
				<span>·</span>
			{/if}
			<span>{selectedCourse.trackedItemCount} items</span>
		</div>
	</div>
{/if}
