<script lang="ts">
	import BarChart3 from '@lucide/svelte/icons/bar-chart-3';
	import StudyFooter from '#lib/components/study/StudyFooter.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import type { ReviewState } from './review.svelte';

	let { review }: { review: ReviewState } = $props();
</script>

<StudyFooter
	label="Review controls"
	arrowKeys={false}
	previous={{
		run: () => review.goToAdjacentReviewQuestion(-1),
		disabled: review.selectedIndex <= 0
	}}
	next={{
		run: () => review.goToAdjacentReviewQuestion(1),
		disabled: review.selectedIndex >= review.filteredReviewEntries.length - 1
	}}
>
	<Button variant="soft" tone="neutral" class="h-11" onclick={() => review.showSummary()}>
		<BarChart3 size={16} /> Summary
	</Button>
</StudyFooter>
