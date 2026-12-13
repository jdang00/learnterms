<script lang="ts">
	import type { FunctionReturnType } from 'convex/server';
	import type { api } from '../../../convex/_generated/api';
	import { Button } from '#lib/components/ui/button/index.js';
	import { formatPageSelection } from './pagePickerSelection';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';

	type Inventory = FunctionReturnType<typeof api.questionStudio.preflight.getCoverage>;
	let {
		inventory,
		pageStats,
		selected,
		onSelect,
		requested = 0
	}: {
		inventory: Inventory;
		pageStats: { pageNumber: number; characters: number }[];
		selected: number[];
		onSelect?: (pages: number[]) => void;
		requested?: number;
	} = $props();

	const scope = $derived(
		pageStats
			.filter((p) => p.characters >= 16 && (!selected.length || selected.includes(p.pageNumber)))
			.map((p) => p.pageNumber)
	);
	const rows = $derived(inventory.pages.filter((r) => scope.includes(r.page)));
	const saved = $derived(rows.filter((r) => r.saved).map((r) => r.page));
	const pending = $derived(rows.filter((r) => r.pending).map((r) => r.page));
	const active = $derived(rows.filter((r) => r.active).map((r) => r.page));
	const free = $derived(scope.filter((n) => !rows.some((r) => r.page === n)));
	const groups = $derived(
		[
			{ label: 'Saved', pages: saved, class: 'text-success-ink' },
			{ label: 'Drafts', pages: pending, class: 'text-primary-ink' },
			{ label: 'In progress', pages: active, class: 'text-warning-ink' },
			{ label: 'Uncited and idle', pages: free, class: 'text-foreground' }
		].filter((g) => g.pages.length)
	);
	let undo = $state<{ previous: number[]; next: string }>();
	function narrow() {
		undo = { previous: [...selected], next: free.join(',') };
		onSelect?.([...free]);
	}
</script>

<details class="surface-muted group mt-4 px-3 py-2.5 text-sm">
	<summary class="flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1">
		<span class="font-medium">Coverage</span>
		<span class="text-xs text-muted-foreground"
			>{inventory.moduleCount} in module · {inventory.pending} pending · {inventory.assigned} in progress</span
		>
		<span class="ml-auto text-xs font-medium text-primary-ink"
			>{free.length} of {scope.length} pages free</span
		>
		<ChevronDown
			size={14}
			class="shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
		/>
	</summary>
	<div class="space-y-3 border-t border-border mt-2.5 pt-3 text-xs leading-relaxed">
		<p class="text-muted-foreground">
			{selected.length ? 'Selected pages' : 'Whole document'} with text. A page can support several decisions.
			Studio also checks uncited questions in this module for overlap.
		</p>
		{#if scope.length}
			<dl class="space-y-1">
				{#each groups as group (group.label)}
					<div class="grid grid-cols-[7rem_minmax(0,1fr)] gap-1">
						<dt class={group.class + ' font-medium'}>{group.label}</dt>
						<dd class="tabular-nums text-foreground/75">{formatPageSelection(group.pages)}</dd>
					</div>
				{/each}
			</dl>
		{:else}
			<p class="text-warning-ink">These pages have too little extracted text to assess coverage.</p>
		{/if}
		{#if inventory.courseCount}
			<p class="text-muted-foreground">
				Studio checks {inventory.courseCount} additional {inventory.courseCount === 1
					? 'question'
					: 'questions'} across this class for repeats, including uncited work. Only direct citations
				count toward page coverage.
			</p>
		{/if}
		{#if inventory.relatedCount || inventory.relatedLimited}
			<p class="text-muted-foreground">
				Includes {inventory.relatedCount} saved {inventory.relatedCount === 1
					? 'question'
					: 'questions'} from this source in other modules of the class.{inventory.relatedLimited
					? ' Coverage from other modules is partial.'
					: ''}
			</p>
		{/if}
		{#if onSelect && undo && undo.next === selected.join(',')}
			<Button
				size="xs"
				variant="outline"
				tone="neutral"
				onclick={() => {
					if (undo) onSelect?.(undo.previous);
					undo = undefined;
				}}>Undo page selection</Button
			>
		{:else if onSelect && free.length && (!selected.length || free.length < selected.length)}
			<Button size="xs" variant="soft" onclick={narrow}
				>Select {free.length} uncited {free.length === 1 ? 'page' : 'pages'}</Button
			>
		{/if}
	</div>
</details>
{#if inventory.launchWarning}
	<p class="mt-2 text-sm text-warning-ink">{inventory.launchWarning}</p>
{/if}
{#if inventory.room < requested}
	<p class="mt-2 text-xs text-warning-ink">
		This module has room for {inventory.room} more. Reduce the mix or choose another module.
	</p>
{/if}
