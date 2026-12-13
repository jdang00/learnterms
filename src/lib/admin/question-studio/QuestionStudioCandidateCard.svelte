<script lang="ts">
	import { Tip } from '#lib/components/ui/tooltip/index.js';
	import Check from '@lucide/svelte/icons/check';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { questionTypeLabel } from './questionStudioTypes';
	import { sanitizeHtml } from '#lib/utils/sanitizeHtml.js';
	import type { CandidateQuestion } from './questionStudioTypes';
	import { candidateConcern } from './questionStudioRun';
	import type { CandidateReview } from './questionStudioRun';

	interface Props {
		candidate: CandidateQuestion;
		isActive: boolean;
		isIncluded: boolean;
		isSaved?: boolean;
		isSkipped?: boolean;
		requiresReview?: boolean;
		running?: boolean;
		review?: CandidateReview;
		onSelect: () => void;
		onToggleInclude: () => void;
	}

	let {
		candidate,
		isActive,
		isIncluded,
		isSaved = false,
		isSkipped = false,
		requiresReview = false,
		running = false,
		review,
		onSelect,
		onToggleInclude
	}: Props = $props();

	const concern = $derived(
		candidateConcern(candidate, review) ||
			(requiresReview ? 'Review the cited passages and check for overlap before publishing.' : '')
	);
	const pages = $derived(candidate.sourceCitations?.map((citation) => citation.pageNumber) ?? []);
	const pageLabel = $derived(
		pages.length
			? (new Set(pages).size > 1 ? 'pp. ' : 'p. ') +
					[...new Set(pages)].sort((a, b) => a - b).join(', ')
			: ''
	);
	const verdictShort = $derived(
		candidate.metadata.curatorEditedAt
			? 'edited'
			: concern
				? 'flagged'
				: review?.verdict === 'accept'
					? running
						? 'draft'
						: 'checked'
					: review?.verdict === 'revise'
						? 'revised'
						: 'cut'
	);
	const verdictTitle = $derived(
		candidate.metadata.reviewMode === 'local'
			? 'Local evidence and structure checks only; review correctness before publishing.'
			: review
				? concern || `Source support: ${review.sourceSupport}, answer: ${review.answerQuality}`
				: ''
	);
</script>

<div
	role="button"
	aria-current={isActive ? 'true' : undefined}
	tabindex="0"
	class="cursor-pointer rounded-2xl px-3 py-2.5 transition-all
		{isActive
		? 'border border-primary/30 bg-primary/8 hover:bg-primary/12'
		: 'border border-border/60 bg-background hover:border-border hover:bg-muted/40'}
		{isSaved || isSkipped ? 'opacity-70' : ''}"
	onclick={onSelect}
	onkeydown={(event) => {
		if (event.target !== event.currentTarget) return;
		if (event.key === 'Enter') onSelect();
		if (event.key === ' ') {
			event.preventDefault();
			event.stopPropagation();
			if (!isSaved && !isSkipped) onToggleInclude();
		}
	}}
>
	<div class="flex items-start gap-3">
		{#if isSaved}
			<span
				class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success/15 text-success-ink"
				role="img"
				aria-label="Saved to module"
			>
				<Check size={12} />
			</span>
		{:else if isSkipped}
			<span class="text-xs font-medium text-muted-foreground">Skipped</span>
		{:else}
			<Checkbox
				class="mt-0.5 size-4"
				aria-label="Select question to save"
				checked={isIncluded}
				onclick={(e) => e.stopPropagation()}
				onCheckedChange={() => onToggleInclude()}
			/>
		{/if}
		<div class="min-w-0 flex-1">
			<div class="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-foreground/45">
				<span>{questionTypeLabel(candidate.questionType)}</span>
				{#if candidate.topicTitle}
					<span class="min-w-0 max-w-[12rem] truncate text-foreground/60">
						{candidate.topicTitle}
					</span>
				{/if}
				{#if pageLabel}
					<span class="font-mono text-foreground/35">{pageLabel}</span>
				{/if}
				{#if review && (!concern || isSaved)}
					<Tip label={verdictTitle}
						><span class="uppercase tracking-wide text-foreground/55">
							{verdictShort}
						</span></Tip
					>
				{/if}
				{#if concern && !isSaved}
					<Tip label={concern}
						><span class="rounded-full bg-warning px-2 py-px font-medium text-warning-foreground">
							Check this
						</span></Tip
					>
				{/if}
			</div>
			<p class="line-clamp-2 text-sm leading-snug text-foreground tiptap-content-inline">
				<!-- eslint-disable-next-line svelte/no-at-html-tags -->
				{@html sanitizeHtml(candidate.stem)}
			</p>
		</div>
	</div>
</div>
