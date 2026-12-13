<script lang="ts">
	import { HARNESS_VERSION } from '../../../convex/questionStudio/version';
	import { formatUsd, unitPrice, type AgentJob } from './questionStudioRun';
	import { questionTypes, questionTypeLabel } from './questionStudioTypes';
	import { Button } from '#lib/components/ui/button/index.js';
	let {
		job,
		onFill,
		kept = 0,
		selected = 0,
		disabled = false
	}: {
		job: AgentJob;
		onFill?: () => void;
		kept?: number;
		selected?: number;
		disabled?: boolean;
	} = $props();
	const current = $derived(
		job.candidates.filter((_, i) => !job.skippedCandidateIndexes?.includes(i))
	);
	const partial = $derived(job.status === 'ready' && current.length < job.requestedCount);
</script>

{#if job.production && job.requestedCounts}
	<div class="surface-sm shrink-0 px-3 py-2 text-xs">
		<div class="flex flex-wrap items-center gap-x-4 gap-y-2 tabular-nums">
			{#each questionTypes as type (type)}
				{#if job.requestedCounts[type]}
					{@const have = current.filter((q) => q.questionType === type).length}
					<span
						class={have === job.requestedCounts[type] ? 'text-success-ink' : 'text-foreground/75'}
					>
						{questionTypeLabel(type)} <strong>{have}/{job.requestedCounts[type]}</strong>
					</span>
				{/if}
			{/each}
			{#if job.production.round > 1}<span class="text-primary-ink"
					>Round {job.production.round}</span
				>{/if}
			{#if job.production.alternates}<span class="text-foreground/65"
					>{job.production.alternates} extra passed</span
				>{/if}
			{#if job.production.withheld}
				<span class="text-foreground/65"
					>{job.production.withheld} withheld · {job.blockedDuplicateCount ?? 0}
					{job.blockedDuplicateCount === 1 ? 'repeat' : 'repeats'}</span
				>
			{/if}
			<div class="ml-auto flex flex-wrap items-baseline gap-x-3 gap-y-1 text-foreground/65">
				{#if job.production.harnessVersion === HARNESS_VERSION}
					<span class="font-medium text-foreground/80">OpenAI · v38</span>
				{/if}
				{#if job.usage}
					<span
						>Est. {formatUsd(job.usage.costUsd)} / {formatUsd(job.production.budgetUsd)} budget</span
					>
					{#if job.usage.costKnownCalls < job.usage.calls}
						<span class="text-warning-ink">Partial cost</span>
					{:else if job.status === 'ready' && job.candidates.length}
						{#if kept}
							<span
								>{unitPrice(job.usage.costUsd / kept)}
								{selected ? 'per question if saved' : 'per saved question'}</span
							>
						{:else}
							<span>{unitPrice(job.usage.costUsd / job.candidates.length)} per draft</span>
						{/if}
					{/if}
				{:else}
					<span>Budget {formatUsd(job.production.budgetUsd)}</span>
				{/if}
			</div>
		</div>
		{#if job.status === 'ready' && job.candidates.length}
			{@const checked = job.production.editorial?.checked ?? 0}
			{#if checked < job.candidates.length}
				<p class="mt-1 text-warning-ink">
					The extra editorial pass covered {checked} of {job.candidates.length}. Check all answers
					and explanations before publishing.
				</p>
			{:else if job.production.editorial?.suggestions}
				{@const suggestions = job.production.editorial.suggestions}
				<p class="mt-1 text-foreground/65">
					{suggestions} suggested {suggestions === 1 ? 'revision' : 'revisions'} available under flagged
					questions.
				</p>
			{/if}
		{/if}
		{#if job.production.coverageWarning}<p class="mt-1 text-warning-ink">
				{job.production.coverageWarning}
			</p>{/if}
		{#if job.overlapCheck === 'checking'}
			<p class="mt-1 text-muted-foreground">Checking the bank and open drafts for new overlaps…</p>
		{:else if job.overlapCheck === 'unavailable' || job.overlapCheck === 'limited'}
			<p class="mt-1 text-warning-ink">
				{job.overlapCheck === 'limited'
					? 'Some course questions were outside the comparison.'
					: 'Could not refresh overlaps. Reopen this run to try again.'}
				Check related work before saving.
			</p>
		{/if}
		{#if partial}
			<div
				class="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2"
			>
				<span class="text-warning-ink"
					>{job.skippedCandidateIndexes?.length
						? job.requestedCount - current.length + ' still needed after skips.'
						: job.statusText}</span
				>
				{#if onFill}<Button {disabled} size="xs" variant="soft" onclick={onFill}
						>Plan missing questions</Button
					>{/if}
			</div>
		{:else if job.status === 'running'}
			<p class="mt-1 text-foreground/60">{job.statusText}</p>
		{/if}
	</div>
{/if}
