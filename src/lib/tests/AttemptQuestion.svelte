<script lang="ts">
	import Matching from '#lib/components/matching/Matching.svelte';
	import AnswerOptions from '#lib/components/AnswerOptions.svelte';
	import FillInTheBlank from '#lib/components/FillInTheBlank.svelte';
	import QuestionMediaStrip from '#lib/components/QuestionMediaStrip.svelte';
	import ExamFindings from '#lib/components/exam-findings/ExamFindings.svelte';
	import { questionSwipe } from '#lib/utils/questionSwipe.js';
	import type { Snippet } from 'svelte';
	import * as Alert from '#lib/components/ui/alert/index.js';
	import { sanitizeHtml } from '#lib/utils/sanitizeHtml.js';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import { isFitb, isMatching, type AttemptRunnerState } from './attempt.svelte';

	// `tools` sits beside the question count on desktop.
	let { runner, tools }: { runner: AttemptRunnerState; tools?: Snippet } = $props();
</script>

{#if runner.currentItem && runner.currentResponse}
	{@const currentItem = runner.currentItem}
	{@const fitb = isFitb(currentItem.question.type)}
	<div
		class="p-3 sm:p-4 sm:text-lg lg:text-xl"
		use:questionSwipe={{
			onnext: () => runner.nextQuestion(),
			onprevious: () => runner.previousQuestion()
		}}
	>
		<div class="mb-1 hidden min-h-8 items-center justify-between ps-2 lg:flex">
			<span class="text-xs font-medium text-foreground/50">
				Question {runner.currentIndex + 1} of {runner.itemCount}
			</span>
			{@render tools?.()}
		</div>

		{#if !fitb}
			<div class="text-base sm:text-xl leading-tight tiptap-content font-medium ms-2 mt-3">
				<!-- eslint-disable-next-line svelte/no-at-html-tags -->
				{@html sanitizeHtml(currentItem.question.stem)}
			</div>
		{/if}

		{#snippet examFindings()}
			<ExamFindings
				findings={currentItem.question.examFindings}
				compact={currentItem.question.examFindingsStyle === 'compact'}
				reveal={false}
				class="ms-2"
			/>
		{/snippet}
		{#if !fitb}
			{@render examFindings()}
		{/if}

		<QuestionMediaStrip questionId={currentItem.questionId} />

		{#if fitb}
			{#if runner.currentSharedQuestion}
				<FillInTheBlank
					qs={runner.uiAdapter}
					currentlySelected={runner.currentSharedQuestion}
					submitOnly={true}
					allowSolution={false}
					showAnswerPanel={false}
					showRevealHint={false}
					belowStem={examFindings}
				/>
			{/if}
		{:else if isMatching(currentItem.question.type)}
			<div class="mt-4 ms-2">
				<div class="text-foreground/60 font-medium text-base sm:text-lg leading-tight mb-1">
					Match each prompt to one answer.
				</div>
				{#if runner.currentSharedQuestion}
					<Matching
						qs={runner.uiAdapter}
						currentlySelected={runner.currentSharedQuestion}
						allowSolution={false}
					/>
				{/if}
			</div>
		{:else}
			<div class="text-foreground/60 font-medium text-base sm:text-lg leading-tight my-3 ms-2">
				Select {currentItem.question.correctAnswerCount ?? 'all that apply'}.
			</div>
			<div class="text-xs text-foreground/45 ms-2 mb-2">
				Selected {runner.selectedCountForCurrentItem()}
				{#if currentItem.question.correctAnswerCount}
					<span> / {currentItem.question.correctAnswerCount}</span>
				{/if}
			</div>
			{#if runner.currentSharedQuestion}
				<AnswerOptions
					qs={runner.uiAdapter}
					currentlySelected={runner.currentSharedQuestion}
					allowElimination={true}
				/>
			{/if}
		{/if}
	</div>

	{#if runner.submitError}
		<Alert.Root tone="error" class="mx-4 mt-2">
			<CircleAlert />
			<Alert.Title>{runner.submitError}</Alert.Title>
		</Alert.Root>
	{/if}
{/if}
