<script lang="ts">
	import { formatUsd, type AgentJob } from './questionStudioRun';
	import { questionTypes, questionTypeLabel } from './questionStudioTypes';
	import { Button } from '#lib/components/ui/button/index.js';
	let {
		job,
		onFill,
		disabled = false
	}: { job: AgentJob; onFill?: () => void; disabled?: boolean } = $props();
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
			<span class="ml-auto text-foreground/65"
				>{#if !job.usage}Budget {formatUsd(job.production.budgetUsd)}{:else}Est. {formatUsd(
						job.usage.costUsd
					)} / {formatUsd(job.production.budgetUsd)} budget{job.usage.calls >
					job.usage.costKnownCalls
						? ' · partial cost'
						: ''}{/if}</span
			>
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
					{suggestions} suggested {suggestions === 1 ? 'rationale' : 'rationales'} available under flagged
					questions.
				</p>
			{/if}
		{/if}
		{#if job.production.coverageWarning}<p class="mt-1 text-warning-ink">
				{job.production.coverageWarning}
			</p>{/if}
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
