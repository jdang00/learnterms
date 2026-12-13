<script lang="ts">
	import CircleHelp from '@lucide/svelte/icons/circle-help';
	import Layers from '@lucide/svelte/icons/layers';
	import {
		selectedContextSize,
		SOURCE_CONTEXT_TARGET,
		type PageCharacterCount
	} from '../source/sourceContext';

	let {
		pageStats,
		selectedPageNumbers,
		loading = false,
		error = '',
		compact = false,
		track = false
	}: {
		pageStats?: PageCharacterCount[];
		selectedPageNumbers: number[];
		loading?: boolean;
		error?: string;
		compact?: boolean;
		track?: boolean;
	} = $props();

	const size = $derived(selectedContextSize(pageStats ?? [], selectedPageNumbers));
	const known = $derived(Boolean(pageStats) && size.complete && !loading && !error);
	const longSelection = $derived(known && size.estimatedTokens > SOURCE_CONTEXT_TARGET.max);
	const filled = $derived(
		Math.min(100, (size.estimatedTokens / SOURCE_CONTEXT_TARGET.broad) * 100)
	);
</script>

{#if !error}
	<section
		class="text-xs {compact ? 'border-t border-border px-4 py-2.5' : 'mt-4'}"
		aria-label="Selected source material"
	>
		<p class="flex flex-wrap items-center gap-1.5 text-foreground/55" aria-live="polite">
			<span>
				{#if known}
					{size.pageCount} source page{size.pageCount === 1 ? '' : 's'} selected.
				{:else if loading}
					Measuring selected pages…
				{:else}
					Choose source pages to start.
				{/if}
			</span>
			<a
				href="https://docs.learnterms.com/docs/admin/source-context"
				target="_blank"
				rel="noopener noreferrer"
				class="inline-flex items-center gap-1 text-foreground/45 underline-offset-2 hover:text-primary-ink hover:underline focus-visible:outline-2 focus-visible:outline-primary"
			>
				<CircleHelp size={13} />
				How much should I give it?
			</a>
		</p>
		{#if track}
			<div
				class="context-track"
				role="meter"
				aria-label="How much of the document is selected"
				aria-valuemin="0"
				aria-valuemax={SOURCE_CONTEXT_TARGET.broad}
				aria-valuenow={known
					? Math.min(size.estimatedTokens, SOURCE_CONTEXT_TARGET.broad)
					: undefined}
				aria-valuetext={known
					? `${size.pageCount} pages selected. Long selections are split into sections.`
					: 'Not measured yet'}
			>
				<div class="context-fill" style:width={`${known ? filled : 0}%`}></div>
			</div>
		{/if}

		{#if longSelection}
			<p class="mt-1.5 flex items-start gap-2 leading-relaxed text-foreground/65">
				<Layers size={13} class="mt-0.5 shrink-0" />
				<span>Studio splits long selections into sections. Each draft cites the text it uses.</span>
			</p>
		{/if}
	</section>
{/if}

<style>
	.context-track {
		position: relative;
		height: 7px;
		margin: 7px 0 2px;
		border-radius: 99px;
		overflow: hidden;
		background: var(--muted-strong);
	}
	.context-fill {
		position: relative;
		height: 100%;
		border-radius: inherit;
		background: var(--primary);
		transition: width 160ms ease;
	}
	@media (prefers-reduced-motion: reduce) {
		.context-fill {
			transition: none;
		}
	}
</style>
