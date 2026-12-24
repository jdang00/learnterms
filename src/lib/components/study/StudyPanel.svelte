<script lang="ts">
	import PanelRight from '@lucide/svelte/icons/panel-right';
	import type { Snippet } from 'svelte';
	import { Button } from '#lib/components/ui/button/index.js';

	let {
		title,
		emoji,
		collapsed = $bindable(false),
		actions,
		rail,
		children
	}: {
		title: string;
		emoji: string;
		collapsed?: boolean;
		/** Buttons beside the collapse toggle. */
		actions?: Snippet;
		/** What stays visible when the panel is collapsed. */
		rail: Snippet;
		children: Snippet;
	} = $props();
</script>

{#snippet toggle()}
	<Button
		variant="ghost"
		tone="neutral"
		shape="circle"
		class="size-9 aria-expanded:bg-transparent"
		onclick={() => (collapsed = !collapsed)}
		aria-label={collapsed ? 'Show panel' : 'Hide panel'}
		aria-expanded={!collapsed}
	>
		<PanelRight size={18} />
	</Button>
{/snippet}

<aside
	aria-label={title}
	data-study-panel
	class="hidden h-full shrink-0 flex-col overflow-x-hidden overflow-y-auto border-l border-border bg-background transition-[width] duration-200 ease-out lg:flex {collapsed
		? 'w-18 items-center gap-4 px-3 py-4'
		: 'w-[min(22rem,30vw)] gap-5 p-6 xl:w-[min(24rem,28vw)]'}"
>
	{#if collapsed}
		{@render toggle()}
		{@render rail()}
	{:else}
		<div class="flex items-start gap-3">
			<span class="shrink-0 text-2xl leading-8">{emoji}</span>
			<h2 class="min-w-0 flex-1 pt-1 text-xl leading-tight font-semibold text-balance break-words">
				{title}
			</h2>
			<div class="-me-2 flex shrink-0">
				{@render actions?.()}
				{@render toggle()}
			</div>
		</div>
		{@render children()}
	{/if}
</aside>
