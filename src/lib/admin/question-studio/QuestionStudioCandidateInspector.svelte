<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Plus from '@lucide/svelte/icons/plus';
	import type { ReviewDecision } from './questionStudioReview.svelte';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import X from '@lucide/svelte/icons/x';
	import QuestionStudioCandidateEditor from './QuestionStudioCandidateEditor.svelte';
	import QuestionStudioWhyThis from './QuestionStudioWhyThis.svelte';
	import { wordingConcern } from '../../../convex/questionStudio/checks';
	import { candidateConcern } from './questionStudioRun';
	import { sanitizeHtml } from '#lib/utils/sanitizeHtml.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import type { CandidateQuestion } from './questionStudioTypes';
	import type { CandidateReview } from './questionStudioRun';

	interface Props {
		candidate: CandidateQuestion;
		index: number;
		total: number;
		isIncluded: boolean;
		isSaved?: boolean;
		isSkipped?: boolean;
		onSkip?: () => void;
		onAdvance?: (decision: ReviewDecision) => void;
		busy?: boolean;
		review?: CandidateReview;
		objective?: string;
		variant?: 'desktop' | 'mobile';
		onToggleInclude: () => void;
		onPrev: () => void;
		onNext: () => void;
		onClose?: () => void;
		canEdit?: boolean;
		onEditingChange?: (editing: boolean) => void;
	}

	let {
		candidate,
		index,
		total,
		isIncluded,
		isSaved = false,
		isSkipped = false,
		onSkip,
		onAdvance,
		busy = false,
		review,
		objective = '',
		variant = 'desktop',
		onToggleInclude,
		onPrev,
		onNext,
		onClose = undefined,
		canEdit = false,
		onEditingChange
	}: Props = $props();

	const isMobile = $derived(variant === 'mobile');
	const concern = $derived(candidateConcern(candidate, review));
	let editing = $state(false);
	let useSuggestion = $state(false);
	const suggested = $derived(
		!candidate.metadata.curatorEditedAt && review?.editorialNote && review.revisedRationale
			? {
					...candidate,
					stem: review.revisedStem ?? candidate.stem,
					options: review.revisedOptions ?? candidate.options,
					rationale: review.revisedRationale
				}
			: undefined
	);

	const caution = $derived(suggested ? wordingConcern(suggested) : undefined);
	function setEditing(value: boolean) {
		editing = value;
		if (!value) useSuggestion = false;
		onEditingChange?.(value);
	}
</script>

<div class="flex h-full w-full min-w-0 flex-col overflow-hidden">
	<!-- Header -->
	<div
		class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border p-3 sm:p-4"
	>
		<span class="whitespace-nowrap text-sm font-medium">
			Question #{index + 1}
			<span class="ml-1.5 text-xs font-normal text-foreground/45">of {total}</span>
		</span>
		<div class="flex flex-wrap items-center gap-1">
			{#if editing}
				<span class="mr-1 text-xs font-medium text-primary-ink">Editing draft</span>
			{:else if isSaved}
				<span
					class="mr-1 flex items-center gap-1.5 rounded-full bg-success/10 px-3 py-1.5 text-xs font-medium text-success-ink"
				>
					<Check size={13} />
					Saved
				</span>
			{:else if !isSkipped}
				<Button
					size="sm"
					class="gap-1.5"
					variant={isIncluded ? 'outline' : 'solid'}
					tone={isIncluded ? 'neutral' : 'primary'}
					onclick={onToggleInclude}
				>
					{#if isIncluded}
						<X size={14} />
						Deselect
					{:else}
						<Plus size={14} />
						Select
					{/if}
				</Button>
			{/if}

			{#if onSkip && !isSaved && !editing}
				<Button
					size="sm"
					variant="ghost"
					tone="neutral"
					onclick={onSkip}
					tooltip={isSkipped ? 'Return to review' : 'Release this topic for another attempt'}
					>{isSkipped ? 'Restore' : 'Skip'}</Button
				>
			{/if}
			{#if canEdit && !isSaved && !isSkipped && candidate.metadata.jobId && !editing}
				<Button
					variant="ghost"
					tone="neutral"
					size="sm"
					shape="circle"
					aria-label="Edit this draft"
					tooltip="Edit this draft"
					onclick={() => setEditing(true)}
				>
					<Pencil size={15} />
				</Button>
			{/if}

			<span class="mx-1 h-5 w-px bg-muted-strong"></span>
			<Button
				variant="ghost"
				tone="neutral"
				size="sm"
				shape="circle"
				aria-label="Previous question"
				disabled={editing || index <= 0}
				onclick={onPrev}
			>
				<ChevronLeft size={16} />
			</Button>
			<Button
				variant="ghost"
				tone="neutral"
				size="sm"
				shape="circle"
				aria-label="Next question"
				disabled={editing || index >= total - 1}
				onclick={onNext}
			>
				<ChevronRight size={16} />
			</Button>
			{#if onClose}
				<span class="mx-1 h-5 w-px bg-muted-strong"></span>
				<Button
					variant="ghost"
					tone="neutral"
					size="sm"
					shape="circle"
					aria-label="Close question"
					tooltip="Close"
					disabled={editing}
					onclick={onClose}
				>
					<X size={16} />
				</Button>
			{/if}
		</div>
	</div>

	{#if editing}
		<QuestionStudioCandidateEditor
			candidate={useSuggestion && suggested ? suggested : candidate}
			{index}
			{isMobile}
			onDone={() => setEditing(false)}
		/>
	{:else}
		<!-- Content -->
		{#key candidate.topicId}
			<div class="min-h-0 flex-1 overflow-y-auto {isMobile ? 'p-4' : 'p-6 pb-12'}">
				{#if candidate.metadata.curatorEditedAt}
					<p class="mb-6 rounded-2xl bg-muted px-4 py-3 text-sm text-foreground/70">
						You edited this draft. The notes below describe the original.
					</p>
				{/if}

				{#if concern && !isSaved}
					<p
						class="mb-6 flex items-start gap-2 rounded-2xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm leading-relaxed"
					>
						<TriangleAlert size={15} class="mt-0.5 shrink-0 text-warning" />
						<span>{concern}</span>
					</p>
				{/if}

				<!-- Question Stem -->
				<div class={isMobile ? 'mb-6' : 'mb-8'}>
					<div
						class="{isMobile
							? 'text-base'
							: 'text-lg'} font-medium leading-relaxed text-foreground tiptap-content"
					>
						<!-- eslint-disable-next-line svelte/no-at-html-tags -->
						{@html sanitizeHtml(candidate.stem)}
					</div>
				</div>

				<!-- Options -->
				<div class={isMobile ? 'mb-4' : 'mb-6'}>
					<h3 class="text-sm font-semibold {isMobile ? 'mb-2' : 'mb-3'}">Options</h3>
					<div class={isMobile ? 'space-y-2' : 'space-y-3'}>
						{#each candidate.options as option, optIndex (optIndex)}
							{@const correct = candidate.correctAnswers.includes(option)}
							<div
								class="flex items-center rounded-full transition-colors {isMobile
									? 'border p-1.5'
									: 'border-2 p-2'} {correct
									? 'border-success bg-success/5'
									: 'border-border bg-muted'}"
							>
								<span
									class="flex shrink-0 items-center justify-center rounded-full border {isMobile
										? 'ms-2 h-4 w-4'
										: 'ms-3 h-5 w-5'} {correct
										? 'border-success bg-success text-success-foreground'
										: 'border-border'}"
								>
									{#if correct}<Check size={isMobile ? 10 : 12} />{/if}
								</span>
								<span
									class="my-2 grow text-wrap break-words {isMobile
										? 'ml-2 text-xs'
										: 'ml-4 text-sm'}"
								>
									<span class="mr-2 select-none font-semibold">
										{String.fromCharCode(65 + optIndex)}.
									</span>
									<span class="tiptap-content">
										<!-- eslint-disable-next-line svelte/no-at-html-tags -->
										{@html sanitizeHtml(option)}
									</span>
								</span>
								{#if correct}
									<span
										class="shrink-0 text-xs font-medium text-success-ink {isMobile
											? 'mr-3'
											: 'mr-4'}"
									>
										{isMobile ? '✓' : '✓ Correct'}
									</span>
								{/if}
							</div>
						{/each}
					</div>
				</div>

				<!-- Rationale -->
				<div class={isMobile ? 'mb-4' : 'mb-6'}>
					<h3 class="text-sm font-semibold {isMobile ? 'mb-2' : 'mb-3'}">Rationale</h3>
					<div class="rounded-2xl border border-border bg-muted/30 {isMobile ? 'p-3' : 'p-4'}">
						<div
							class="prose prose-sm dark:prose-invert max-w-none tiptap-content text-sm leading-relaxed text-foreground/80"
						>
							<!-- eslint-disable-next-line svelte/no-at-html-tags -->
							{@html sanitizeHtml(candidate.rationale)}
						</div>
					</div>
				</div>

				{#if suggested && !isSaved && !isSkipped}
					<div class="surface-muted mb-4 space-y-2 p-3">
						<h3 class="text-sm font-semibold">
							{review?.revisedStem || review?.revisedOptions
								? 'Suggested revision'
								: 'Suggested rationale'}
						</h3>
						{#if caution}<p class="text-xs font-medium text-warning-ink">{caution.note}</p>{/if}
						{#if review?.revisedStem}
							<p class="text-sm font-medium leading-relaxed">
								<!-- eslint-disable-next-line svelte/no-at-html-tags -->
								{@html sanitizeHtml(suggested.stem)}
							</p>
						{/if}
						{#if review?.revisedOptions}
							<ol class="list-inside list-[upper-alpha] space-y-1 text-sm">
								{#each suggested.options as option (option)}
									{@const correct = option === candidate.correctAnswers[0]}
									<li class={correct ? 'font-medium text-success-ink' : ''}>
										<!-- eslint-disable-next-line svelte/no-at-html-tags -->
										{@html sanitizeHtml(option)}
										{#if correct}<span class="ml-1 text-xs">✓ Correct</span>{/if}
									</li>
								{/each}
							</ol>
						{/if}
						<div class="text-sm leading-relaxed">
							<!-- eslint-disable-next-line svelte/no-at-html-tags -->
							{@html sanitizeHtml(suggested.rationale)}
						</div>
						<p class="text-xs text-foreground/65">
							Checked against the same passages. The answer is unchanged. Your original stays until
							you apply the edit.
						</p>
						{#if canEdit && candidate.metadata.jobId}
							<Button
								size="sm"
								variant="outline"
								disabled={busy}
								onclick={() => {
									useSuggestion = true;
									setEditing(true);
								}}>Use in editor</Button
							>
						{/if}
					</div>
				{/if}
				<QuestionStudioWhyThis {candidate} {index} {review} {objective} compact={isMobile} />
				{#if onAdvance && !isSaved && !isIncluded && !isSkipped}
					<div class="mt-4 flex flex-wrap justify-end gap-2 border-t border-border pt-3">
						<Button
							disabled={busy}
							size="sm"
							variant="outline"
							tone="neutral"
							onclick={() => onAdvance?.('skip')}>Skip &amp; next</Button
						>
						<Button disabled={busy} size="sm" onclick={() => onAdvance?.('keep')}
							>Keep &amp; next</Button
						>
					</div>
				{/if}
			</div>
		{/key}
	{/if}
</div>
