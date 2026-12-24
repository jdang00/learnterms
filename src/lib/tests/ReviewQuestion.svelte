<script lang="ts">
	import QuestionSources from '#lib/components/QuestionSources.svelte';
	import MatchingBoard from '#lib/components/matching/MatchingBoard.svelte';
	import MatchResultCell from '#lib/components/matching/MatchResultCell.svelte';
	import ExamFindings from '#lib/components/exam-findings/ExamFindings.svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { formatClock } from '#lib/utils/format.js';
	import { getRationale, hasRationale } from '#lib/utils/rationale.js';
	import { sanitizeHtml } from '#lib/utils/sanitizeHtml.js';
	import Clock from '@lucide/svelte/icons/clock';
	import {
		isFitb,
		isMatching,
		isSkippedItem,
		matchingReview,
		multiSelectAnalysis
	} from './results';
	import type { ReviewState } from './review.svelte';

	let { review }: { review: ReviewState } = $props();
</script>

{#if review.selectedItem}
	{@const selectedItem = review.selectedItem}
	<div class="text-md sm:text-lg lg:text-xl p-4 sm:pe-4">
		<div class="flex flex-row justify-between items-start mb-1">
			<div>
				<div class="text-xs text-foreground/40 font-medium">
					<span class="max-lg:hidden">
						Question {review.selectedOriginalIndex + 1} of {review.reviewEntries.length}
						{#if review.reviewFilter !== 'all'}
							<span class="text-foreground/30 mx-1">·</span>
							Filtered {review.selectedIndex + 1} of {review.filteredReviewEntries.length}
						{/if}
						{#if selectedItem.moduleTitle}
							<span class="text-foreground/30 mx-1">·</span>
						{/if}
					</span>
					{selectedItem.moduleTitle}
				</div>
				<div class="mt-1.5">
					<Badge
						variant="solid"
						size="sm"
						tone={isSkippedItem(selectedItem)
							? 'warning'
							: selectedItem.score?.isCorrect
								? 'success'
								: 'error'}
					>
						{isSkippedItem(selectedItem)
							? 'Skipped'
							: selectedItem.score?.isCorrect
								? 'Correct'
								: 'Incorrect'}
					</Badge>
					{#if selectedItem.response?.isFlagged}
						<Badge variant="solid" tone="warning" size="sm" class="ml-1">Flagged</Badge>
					{/if}
				</div>
			</div>
			<div class="text-xs text-foreground/40 flex items-center gap-1">
				<Clock size={12} />
				{formatClock(selectedItem.response?.timeSpentMs ?? 0)}
			</div>
		</div>

		<div class="text-base sm:text-xl leading-tight tiptap-content font-medium ms-2 mt-4">
			<!-- eslint-disable-next-line svelte/no-at-html-tags -->
			{@html sanitizeHtml(selectedItem.question.stem)}
		</div>

		<ExamFindings
			findings={selectedItem.question.examFindings}
			compact={selectedItem.question.examFindingsStyle === 'compact'}
			class="ms-2"
		/>

		{#if isFitb(selectedItem.question.type)}
			<div class="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4 ms-2">
				<div class="rounded-full border-2 border-border bg-muted p-3 px-6">
					<div class="text-xs text-foreground/40 mb-1">Your answer</div>
					<div class="font-medium text-sm">
						{selectedItem.response?.textResponse ||
							selectedItem.response?.selectedOptions?.[0] ||
							'No answer given'}
					</div>
				</div>
				<div class="rounded-full border-2 border-success/30 bg-success/5 p-3 px-6">
					<div class="text-xs text-foreground/40 mb-1">Correct answer</div>
					<div class="font-medium text-sm text-success-ink">
						{#each selectedItem.correctAnswerDisplay as ans, i (i)}
							{#if i > 0},
							{/if}{ans}
						{/each}
					</div>
				</div>
			</div>
		{:else if isMatching(selectedItem.question.type)}
			{@const stats = matchingReview(selectedItem)}
			<div class="mt-5 ms-2 space-y-3">
				<div class="flex flex-wrap gap-2">
					<Badge variant="soft" size="md">
						Matched: {stats.correct}/{stats.total}
					</Badge>
					{#if stats.incorrect > 0}
						<Badge variant="soft" tone="error" size="md">
							Incorrect: {stats.incorrect}
						</Badge>
					{/if}
					{#if stats.unanswered > 0}
						<Badge variant="soft" tone="warning" size="md">
							Skipped: {stats.unanswered}
						</Badge>
					{/if}
				</div>

				{#if stats.rows.length === 0}
					<div class="surface-sm p-4 text-sm text-foreground/50">
						No matching pairs found for this question.
					</div>
				{:else}
					<MatchingBoard rows={stats.rows}>
						{#snippet answer(row)}
							<MatchResultCell chosen={row.chosen} correct={row.correct} status={row.status} />
						{/snippet}
					</MatchingBoard>
				{/if}
			</div>
		{:else}
			{@const mcqAnalysis = multiSelectAnalysis(selectedItem)}
			<div class="flex flex-wrap gap-2 mt-4 ms-2">
				<Badge variant="soft" size="md">
					Selected {selectedItem.response?.selectedOptions?.length ?? 0}
				</Badge>
				<Badge variant="soft" tone="success" size="md">
					Correct picks: {mcqAnalysis.correctlySelectedCount}
				</Badge>
				{#if mcqAnalysis.missedCorrectCount > 0}
					<Badge variant="soft" tone="warning" size="md">
						Missed correct: {mcqAnalysis.missedCorrectCount}
					</Badge>
				{/if}
				{#if mcqAnalysis.incorrectSelectedCount > 0}
					<Badge variant="soft" tone="error" size="md">
						Wrong picks: {mcqAnalysis.incorrectSelectedCount}
					</Badge>
				{/if}
				{#if !selectedItem.score?.isCorrect && mcqAnalysis.hasPartialCreditLikePattern}
					<Badge variant="soft" size="md">
						Partially correct selections (score still counted as incorrect)
					</Badge>
				{/if}
			</div>
			<div class="flex flex-col justify-start space-y-2 md:space-y-3 lg:space-y-4 mt-5">
				{#each selectedItem.question.options as option, i (option.id)}
					{@const selected = (selectedItem.response?.selectedOptions ?? []).includes(option.id)}
					{@const correct = (selectedItem.correctAnswerDisplay ?? []).includes(option.id)}
					<label
						class="rounded-full flex items-center transition-colors border-2 p-2 md:p-3
						{correct
							? 'border-success bg-success/5'
							: selected
								? 'border-error bg-error/5'
								: 'border-border bg-muted'}"
					>
						<Checkbox
							class="size-4 ms-4 disabled:opacity-100 {correct
								? 'border-success data-checked:border-success data-checked:bg-success data-checked:text-success-foreground'
								: selected
									? 'border-error data-checked:border-error data-checked:bg-error data-checked:text-error-foreground'
									: ''}"
							checked={selected}
							disabled
						/>
						<span class="grow text-wrap break-words ml-3 md:ml-4 my-3 text-sm md:text-base">
							<span class="font-semibold mr-2 select-none">{String.fromCharCode(65 + i)}.</span>
							<!-- eslint-disable-next-line svelte/no-at-html-tags -->
							<span class="tiptap-content">{@html sanitizeHtml(option.text)}</span>
						</span>
						{#if correct}
							<Badge variant="soft" tone="success" size="sm" class="mr-4">Correct</Badge>
						{:else if selected}
							<Badge variant="soft" tone="error" size="sm" class="mr-4">Your pick</Badge>
						{/if}
					</label>
				{/each}
			</div>
		{/if}

		<!-- Rationale -->
		{#if hasRationale(selectedItem.question)}
			<Card.Root class="mt-6 ms-2 py-0 shadow-none">
				<Card.Content class="p-8">
					<h3 class="text-base font-semibold">Rationale</h3>
					<div class="tiptap-content text-sm text-foreground/80">
						<!-- eslint-disable-next-line svelte/no-at-html-tags -->
						{@html sanitizeHtml(getRationale(selectedItem.question))}
					</div>
					<QuestionSources sources={selectedItem.question.sources} />
				</Card.Content>
			</Card.Root>
		{:else}
			<div class="surface-sm p-4 mt-6 ms-2">
				<div class="text-sm text-foreground/40">No rationale available for this question.</div>
			</div>
		{/if}
	</div>
{/if}
