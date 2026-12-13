<script lang="ts">
	import { useQuery } from 'convex-svelte';
	import type { FunctionReturnType } from 'convex/server';
	import { api } from '../../../convex/_generated/api';
	import { LoadingState } from '#lib/components/ui/spinner/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { candidateConcern, type AgentJob, type CandidateReview } from './questionStudioRun';

	type Check = FunctionReturnType<typeof api.questionStudio.preflight.checkSelection>;
	let {
		job,
		moduleTitle,
		indexes,
		flags,
		reviews,
		disabled,
		onInspect,
		onPublish,
		example
	}: {
		job: AgentJob | null;
		moduleTitle: string;
		indexes: number[];
		flags: number[];
		reviews: CandidateReview[];
		disabled: boolean;
		onInspect: (index: number) => void;
		onPublish: (confirmedFlags: number[]) => void;
		example?: Check;
	} = $props();
	let open = $state(false);
	let snapshot = $state('');
	let approved = $state('');
	let inspect = $state<number>();
	const selection = $derived(
		JSON.stringify([
			job?._id,
			flags,
			indexes.map((i) => [i, job?.candidates[i]?.metadata.curatorRevision ?? 0])
		])
	);
	const changed = $derived(snapshot !== selection || disabled);
	const live = useQuery(api.questionStudio.preflight.checkSelection, () =>
		open && !changed && job && !example ? { jobId: job._id, candidateIndexes: indexes } : 'skip'
	);
	const current = $derived(example ?? live.data);
	const concerns = $derived(
		[...new Set([...flags, ...(current?.medium ?? []), ...(current?.high ?? [])])].sort(
			(a, b) => a - b
		)
	);
	const confirmation = $derived(JSON.stringify([selection, current]));
	const incomplete = $derived(
		flags.some(
			(i) =>
				!reviews[i] ||
				(job?.production?.editorial?.flaggedIndexes.includes(i) && !reviews[i].editorialNote)
		)
	);
	const blocked = $derived(
		!current ||
			!!live.error ||
			changed ||
			!!current.high.length ||
			incomplete ||
			(concerns.length > 0 && approved !== confirmation)
	);
	function afterClose(visible: boolean) {
		if (visible || inspect === undefined) return;
		const index = inspect;
		inspect = undefined;
		if (snapshot === selection) onInspect(index);
	}
</script>

<Button
	size="sm"
	variant="outline"
	tone="neutral"
	{disabled}
	onclick={() => {
		snapshot = selection;
		approved = '';
		inspect = undefined;
		open = true;
	}}>Publish…</Button
>
<Dialog.Root bind:open onOpenChangeComplete={afterClose}>
	<Dialog.Content sheet>
		<Dialog.Header>
			<Dialog.Title
				>Publish {indexes.length} question{indexes.length === 1 ? '' : 's'} to {moduleTitle}?</Dialog.Title
			>
			<Dialog.Description
				>Students can see published questions. Check each selected answer and explanation against
				its cited passages, including any edits.</Dialog.Description
			>
		</Dialog.Header>
		{#if changed}
			<p class="text-sm text-warning-ink">The selection changed. Go back and check it again.</p>
		{:else if live.error}
			<p class="text-sm text-warning-ink">
				Could not verify the latest coverage. Check the source and reopen Publish.
			</p>
		{:else if !current}
			<LoadingState inline label="Checking current questions and open runs…" />
		{:else}
			{#if current.limited}
				<p class="text-sm text-warning-ink">
					Coverage from other modules is partial. Check the rest of the class for repeats.
				</p>
			{/if}
			{#if concerns.length}
				<div class="surface-muted space-y-3 p-3">
					<p class="text-sm font-medium text-warning-ink">
						{current.high.length
							? 'Resolve likely repeats before publishing'
							: 'Flagged in your selection'}
					</p>
					<ul class="max-h-44 space-y-2 overflow-y-auto text-sm">
						{#each concerns as i (i)}
							<li>
								<Button
									size="xs"
									variant="outline"
									tone="neutral"
									aria-label={'Inspect question ' + (i + 1)}
									onclick={() => {
										inspect = i;
										open = false;
									}}>Q{i + 1}</Button
								>
								{#if current.high.includes(i)}
									Likely repeat. Compare related questions, then edit or deselect this draft.
								{:else}
									{#if current.medium.includes(i) && job?.candidates[i]?.duplicateRisk !== 'medium'}Possible
										overlap with a saved question or open draft.{/if}
									{#if job && flags.includes(i)}{candidateConcern(job.candidates[i], reviews[i]) ||
											'Check this question against the quoted material.'}{/if}
								{/if}
							</li>
						{/each}
					</ul>
					{#if !current.high.length}
						{#if incomplete}
							<p class="text-xs text-warning-ink">
								Waiting for the review notes for these questions.
							</p>
						{:else}
							<div class="flex items-center gap-2 text-sm">
								<Checkbox
									id="studio-confirm-flags"
									checked={approved === confirmation}
									onCheckedChange={(checked) => (approved = checked ? confirmation : '')}
								/>
								<label for="studio-confirm-flags"
									>I checked the flagged questions and any related work.</label
								>
							</div>
						{/if}
					{/if}
				</div>
			{:else}
				<p class="text-sm text-muted-foreground">
					No new overlap warnings in the questions and open runs checked.
				</p>
			{/if}
		{/if}
		<Dialog.Footer>
			<Button variant="ghost" tone="neutral" onclick={() => (open = false)}>Keep reviewing</Button>
			<Button
				disabled={blocked}
				onclick={() => {
					open = false;
					onPublish(concerns);
				}}>Confirm and publish</Button
			>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
