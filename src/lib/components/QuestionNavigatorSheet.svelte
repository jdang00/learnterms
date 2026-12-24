<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import Sheet from './Sheet.svelte';
	import QuestionCell from './study/QuestionCell.svelte';
	import {
		STATUS_FILL,
		STATUS_LABEL,
		type NavigatorItem,
		type NavigatorStatus
	} from './study/navigator.js';

	let {
		open = $bindable(false),
		title = 'Questions',
		description,
		items,
		currentIndex,
		onselect,
		filters,
		footer
	}: {
		open?: boolean;
		title?: string;
		description?: string;
		items: NavigatorItem[];
		currentIndex: number;
		onselect: (index: number) => void;
		filters?: Snippet;
		footer?: Snippet;
	} = $props();

	let grid = $state<HTMLOListElement>();

	const present = $derived(
		(Object.keys(STATUS_LABEL) as NavigatorStatus[]).filter((status) =>
			items.some((item) => item.status === status)
		)
	);
	const anyFlagged = $derived(items.some((item) => item.flagged));

	$effect(() => {
		if (!open) return;
		void tick().then(() =>
			grid?.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' })
		);
	});

	function choose(index: number) {
		open = false;
		onselect(index);
	}
</script>

<Sheet bind:open {title} {description} expandable {footer}>
	{#if filters}
		<div class="-mx-5 mb-3 flex gap-2 overflow-x-auto px-5 pb-1">
			{@render filters()}
		</div>
	{/if}

	{#if items.length}
		<ol
			bind:this={grid}
			class="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-2 py-1"
			aria-label="{title}: tap one to open it"
		>
			{#each items as item, index (item.id)}
				<li>
					<QuestionCell
						number={item.number ?? index + 1}
						status={item.status}
						flagged={item.flagged}
						current={index === currentIndex}
						class="h-11 w-full rounded-xl"
						onclick={() => choose(index)}
					/>
				</li>
			{/each}
		</ol>
	{:else}
		<p class="py-6 text-center text-sm text-foreground/60">No questions match this filter.</p>
	{/if}

	{#if present.length > 1 || anyFlagged}
		<ul class="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-foreground/60" aria-hidden="true">
			{#each present as status (status)}
				<li class="flex items-center gap-1.5">
					<span class="size-3 rounded-[4px] {STATUS_FILL[status]}"></span>{STATUS_LABEL[status]}
				</li>
			{/each}
			{#if anyFlagged}
				<li class="flex items-center gap-1.5">
					<span class="size-3 rounded-full bg-warning"></span>Flagged
				</li>
			{/if}
		</ul>
	{/if}
</Sheet>
