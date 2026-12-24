<script lang="ts">
	import Plus from '@lucide/svelte/icons/plus';
	import { resolve } from '$app/paths';
	import QuestionAttachmentsSidebar from '#lib/components/QuestionAttachmentsSidebar.svelte';
	import StudyPanel from '#lib/components/study/StudyPanel.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { RadialProgress } from '#lib/components/ui/radial-progress/index.js';
	import type { Id } from '../../convex/_generated/dataModel';
	import type { AttemptResults } from './results';
	import type { ReviewState } from './review.svelte';

	let {
		review,
		attempt,
		classId
	}: { review: ReviewState; attempt: AttemptResults['attempt']; classId: Id<'class'> } = $props();
	let collapsed = $state(false);

	const summary = $derived(attempt.resultSummary);
	const stats = $derived([
		{ label: 'Correct', value: summary?.correctCount ?? 0, tone: 'text-success-ink' },
		{ label: 'Wrong', value: summary?.incorrectCount ?? 0, tone: 'text-error-ink' },
		{ label: 'Skipped', value: summary?.unansweredCount ?? 0, tone: '' }
	]);
</script>

{#snippet score()}
	<RadialProgress
		value={summary?.scorePct ?? 0}
		tone={summary?.passed ? 'success' : 'error'}
		thickness={3}
		label="Score"
		class="shrink-0 text-xs font-bold"
	>
		{summary?.scorePct ?? 0}%
	</RadialProgress>
{/snippet}

<StudyPanel title={attempt.className ?? 'Class'} emoji="📋" bind:collapsed>
	{#snippet rail()}
		{@render score()}
		<QuestionAttachmentsSidebar
			questionId={review.selectedItem?.questionId}
			showSolution={true}
			solutionOnlyBehavior="show"
			showSolutionBadges={true}
			collapsed={true}
		/>
	{/snippet}

	<div class="flex items-center gap-3 text-sm">
		{@render score()}
		<div>
			<div class="font-semibold">{summary?.passed ? 'Passed' : 'Not Passed'}</div>
			<div class="text-xs text-foreground/60">
				{summary?.scoreEarned ?? 0}/{summary?.scorePossible ?? 0} points
			</div>
		</div>
	</div>

	<div class="grid grid-cols-3 gap-2 text-sm">
		{#each stats as { label, value, tone } (label)}
			<div class="surface-sm p-2 text-center">
				<div class="font-bold {tone}">{value}</div>
				<div class="text-xs text-foreground/50">{label}</div>
			</div>
		{/each}
	</div>

	<Button href={resolve('/classes/[classId]/tests/new', { classId })} variant="soft">
		<Plus size={16} /> New Test
	</Button>

	<QuestionAttachmentsSidebar
		questionId={review.selectedItem?.questionId}
		showSolution={true}
		solutionOnlyBehavior="show"
		showSolutionBadges={true}
	/>
</StudyPanel>
