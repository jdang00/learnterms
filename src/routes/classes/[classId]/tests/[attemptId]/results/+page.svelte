<script lang="ts">
	import { page } from '$app/state';
	import type { Id } from '../../../../../../convex/_generated/dataModel';
	import ResultsSummary from '#lib/tests/ResultsSummary.svelte';
	import ReviewSidebar from '#lib/tests/ReviewSidebar.svelte';
	import ReviewFilters from '#lib/tests/ReviewFilters.svelte';
	import MobileStudyBar from '#lib/components/MobileStudyBar.svelte';
	import QuestionNavigatorSheet from '#lib/components/QuestionNavigatorSheet.svelte';
	import QuestionNavigator from '#lib/components/study/QuestionNavigator.svelte';
	import StudyShell from '#lib/components/study/StudyShell.svelte';
	import ReviewQuestion from '#lib/tests/ReviewQuestion.svelte';
	import ReviewDock from '#lib/tests/ReviewDock.svelte';
	import { ReviewState } from '#lib/tests/review.svelte.js';
	import { fade } from 'svelte/transition';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import * as Alert from '#lib/components/ui/alert/index.js';
	import { LoadingState } from '#lib/components/ui/spinner/index.js';

	let { data } = $props();

	const classId = $derived(page.params.classId as Id<'class'>);
	const resultsQuery = $derived(data.results);

	const review = new ReviewState(() => resultsQuery?.data ?? undefined);
	let navigatorOpen = $state(false);

	$effect(() => {
		review.reconcileSelection();
	});
</script>

<div class="flex h-dvh flex-col lg:h-[calc(100dvh-4rem)]" transition:fade={{ duration: 200 }}>
	{#if resultsQuery?.isLoading}
		<LoadingState label="Loading your results…" class="flex-1 text-base" />
	{:else if !resultsQuery || resultsQuery.error}
		<div class="flex-1 flex items-center justify-center p-4">
			<Alert.Root tone="error" class="max-w-md">
				<CircleAlert />
				<Alert.Title>{data.loadError ?? resultsQuery?.error?.toString()}</Alert.Title>
			</Alert.Root>
		</div>
	{:else if resultsQuery.data}
		{@const attempt = resultsQuery.data.attempt}
		{@const summary = attempt.resultSummary}

		{#if review.tab === 'summary'}
			<ResultsSummary {attempt} {classId} onReview={() => review.showReview()} />
		{:else}
			<StudyShell>
				{#snippet header()}
					<MobileStudyBar
						title={attempt.className ?? 'Class'}
						emoji="📋"
						subtitle="Question {review.selectedIndex + 1} of {review.filteredReviewEntries.length}"
						backLabel="Back to summary"
						onback={() => review.showSummary()}
						onnavigate={() => (navigatorOpen = true)}
					>
						{#snippet trailing()}
							<Badge
								variant="solid"
								tone={summary?.passed ? 'success' : 'error'}
								size="sm"
								class="me-2"
							>
								{summary?.scorePct ?? 0}%
							</Badge>
						{/snippet}
					</MobileStudyBar>
				{/snippet}
				{#snippet navigator()}
					<QuestionNavigator
						items={review.navigatorItems}
						currentIndex={review.selectedIndex}
						onselect={(index) => review.goToReviewQuestion(index)}
						onback={() => review.showSummary()}
						backLabel="Back to summary"
					/>
				{/snippet}
				{#snippet panel()}
					<ReviewSidebar {review} {attempt} {classId} />
				{/snippet}
				{#snippet footer()}
					<ReviewDock {review} />
				{/snippet}

				<div class="hidden px-4 pt-2 lg:block"><ReviewFilters {review} /></div>
				<ReviewQuestion {review} />
			</StudyShell>

			<QuestionNavigatorSheet
				bind:open={navigatorOpen}
				title="Questions"
				items={review.navigatorItems}
				currentIndex={review.selectedIndex}
				onselect={(index) => review.goToReviewQuestion(index)}
			>
				{#snippet filters()}<ReviewFilters {review} />{/snippet}
			</QuestionNavigatorSheet>
		{/if}
	{/if}
</div>
