<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { sanitizeHtml } from '#lib/utils/sanitizeHtml.js';
	import { passageMarkup } from './questionStudioPassage';
	import '../content-library/markdown-preview.css';

	let { page, quote, anchor }: { page: number; quote: string; anchor?: string } = $props();
	let raw = $state(false);
	const markup = $derived(passageMarkup(quote, anchor));
	const start = $derived(anchor ? quote.indexOf(anchor) : -1);
</script>

<div class="mt-3 flex items-center justify-between gap-2 text-xs font-medium">
	<span>Page {page}</span>
	{#if markup}
		<Button
			size="xs"
			variant="ghost"
			tone="neutral"
			aria-pressed={raw}
			onclick={() => (raw = !raw)}
		>
			{raw ? 'Show formatting' : 'Show extracted text'}
		</Button>
	{/if}
</div>
<blockquote
	class="passage mt-1 min-w-0 overflow-x-auto border-l-2 border-primary/40 pl-3 [overflow-wrap:anywhere]"
>
	{#if !raw && markup}
		<!-- eslint-disable-next-line svelte/no-at-html-tags -- sanitize parsed lecture text before display -->
		<div class="markdown-preview">{@html sanitizeHtml(markup)}</div>
	{:else}
		<div class="whitespace-pre-wrap">
			{#if anchor && start >= 0}{quote.slice(0, start)}<mark>{anchor}</mark>{quote.slice(
					start + anchor.length
				)}{:else}{quote}{/if}
		</div>
	{/if}
</blockquote>

<style>
	.passage :global(mark) {
		background-color: color-mix(in oklab, var(--warning) 22%, transparent);
		color: var(--foreground);
	}
	.passage :global(.markdown-preview),
	.passage :global(.markdown-preview :is(h1, h2, h3, h4, h5, h6)) {
		font-family: inherit;
		font-size: inherit;
	}
	.passage :global(.markdown-preview > :first-child) {
		margin-top: 0;
	}
	.passage :global(.markdown-preview > :last-child) {
		margin-bottom: 0;
	}
</style>
