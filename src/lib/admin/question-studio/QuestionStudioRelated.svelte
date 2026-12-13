<script lang="ts">
	import { useQuery } from 'convex-svelte';
	import type { FunctionReturnType } from 'convex/server';
	import { api } from '../../../convex/_generated/api';
	import type { Id } from '../../../convex/_generated/dataModel';
	import { LoadingState } from '#lib/components/ui/spinner/index.js';
	import * as Empty from '#lib/components/ui/empty/index.js';
	import { pageRuns, runLabel } from '#lib/utils/questionSources.js';

	type Matches = FunctionReturnType<typeof api.questionStudio.preflight.compareCandidate>;
	let {
		jobId,
		index,
		example
	}: {
		jobId?: Id<'questionStudioJobs'>;
		index: number;
		example?: Matches;
	} = $props();
	let open = $state(false);
	const related = useQuery(api.questionStudio.preflight.compareCandidate, () =>
		open && jobId ? { jobId, candidateIndex: index } : 'skip'
	);
	const matches = $derived(example ?? related.data);
</script>

<details class="surface-inset p-3" bind:open>
	<summary class="cursor-pointer text-xs font-medium text-primary-ink"
		>Compare related questions</summary
	>
	{#if open}
		{#if related.error}
			<p class="mt-2 text-xs text-warning-ink">
				Could not load comparisons. Check the other questions before saving.
			</p>
		{:else if !matches}
			<LoadingState inline label="Checking the bank and open runs…" class="mt-2 text-xs" />
		{:else if !matches.length}
			<Empty.Root class="gap-1 p-3">
				<Empty.Description
					>No close wording or answer matches found. Check whether another question tests the same
					fact.</Empty.Description
				>
			</Empty.Root>
		{:else}
			<p class="mt-2 text-xs text-muted-foreground">
				Look for the same decision, even if the case or numbers changed.
			</p>
			{#each matches as q, i (i)}
				<div class="mt-3 space-y-1 border-t border-border pt-3 text-sm">
					<div class="flex flex-wrap gap-2 text-xs font-medium">
						<span>{q.origin}</span>
						{#if q.pages.length}<span>{pageRuns(q.pages).map(runLabel).join(', ')}</span>{/if}
						{#if q.risk === 'high'}<span class="text-warning-ink">Likely repeat</span
							>{:else if q.risk === 'medium'}<span class="text-warning-ink">Possible overlap</span
							>{/if}
					</div>
					<p class="break-words text-foreground">{q.stem}</p>
					{#if q.answer}<p class="break-words text-foreground/70">
							<span class="font-medium">Answer</span> · {q.answer}
						</p>{/if}
				</div>
			{/each}
		{/if}
	{/if}
</details>
