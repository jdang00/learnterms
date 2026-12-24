<script lang="ts">
	import { SegmentedControl } from '#lib/components/ui/segmented-control/index.js';
	import type { ReviewState } from './review.svelte';

	let { review }: { review: ReviewState } = $props();
	const counts = $derived(review.reviewFilterCounts);
</script>

<SegmentedControl
	bind:value={review.reviewFilter}
	activeVariant="soft"
	track="none"
	aria-label="Show questions"
	options={[
		{ value: 'all', label: `All ${counts.all}` },
		{
			value: 'incorrect',
			label: `Incorrect ${counts.incorrect}`,
			tone: 'error',
			disabled: !counts.incorrect
		},
		{
			value: 'flagged',
			label: `Flagged ${counts.flagged}`,
			tone: 'warning',
			disabled: !counts.flagged
		},
		{
			value: 'unanswered',
			label: `Unanswered ${counts.unanswered}`,
			tone: 'info',
			disabled: !counts.unanswered
		}
	]}
/>
