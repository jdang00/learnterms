<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import { prefersReducedMotion } from 'svelte/motion';
	import { Button } from '#lib/components/ui/button/index.js';
	import type { NavigatorItem } from './navigator.js';
	import QuestionCell from './QuestionCell.svelte';

	let {
		items,
		currentIndex,
		onselect,
		onback,
		backLabel = 'Back'
	}: {
		items: NavigatorItem[];
		currentIndex: number;
		onselect: (index: number) => void;
		onback?: () => void;
		backLabel?: string;
	} = $props();

	let list = $state<HTMLOListElement>();

	// Scrolls the list itself rather than using scrollIntoView, which would also move the page.
	$effect(() => {
		const cell = list?.children[currentIndex] as HTMLElement | undefined;
		if (!list || !cell || !items.length) return;
		const context = cell.offsetHeight * 1.5;
		const above = cell.offsetTop - context;
		const below = cell.offsetTop + cell.offsetHeight + context - list.clientHeight;
		const top = list.scrollTop > above ? above : list.scrollTop < below ? below : null;
		if (top !== null)
			list.scrollTo({ top, behavior: prefersReducedMotion.current ? 'auto' : 'smooth' });
	});
</script>

<nav
	aria-label="Questions"
	data-study-nav
	class="hidden w-20 shrink-0 flex-col items-center border-r border-border bg-background lg:flex"
>
	{#if onback}
		<div class="flex w-full justify-center border-b border-border py-2">
			<Button
				variant="ghost"
				tone="neutral"
				shape="circle"
				aria-label={backLabel}
				tooltip={backLabel}
				tooltipSide="right"
				onclick={onback}
			>
				<ChevronLeft size={20} />
			</Button>
		</div>
	{/if}
	<ol
		bind:this={list}
		class="relative flex min-h-0 w-full flex-1 flex-col items-center gap-2 overflow-y-auto overscroll-contain py-3 [scrollbar-width:thin]"
	>
		{#each items as item, index (item.id)}
			<li>
				<QuestionCell
					number={item.number ?? index + 1}
					status={item.status}
					flagged={item.flagged}
					current={index === currentIndex}
					onclick={() => onselect(index)}
				/>
			</li>
		{/each}
	</ol>
</nav>
