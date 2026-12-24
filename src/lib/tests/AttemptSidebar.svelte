<script lang="ts">
	import Clock from '@lucide/svelte/icons/clock';
	import Flag from '@lucide/svelte/icons/flag';
	import Wifi from '@lucide/svelte/icons/wifi';
	import WifiOff from '@lucide/svelte/icons/wifi-off';
	import QuestionAttachmentsSidebar from '#lib/components/QuestionAttachmentsSidebar.svelte';
	import StudyPanel from '#lib/components/study/StudyPanel.svelte';
	import { Progress } from '#lib/components/ui/progress/index.js';
	import { RadialProgress } from '#lib/components/ui/radial-progress/index.js';
	import { formatClock } from '#lib/utils/format.js';
	import { syncStatusIcon, syncStatusLabel, type AttemptRunnerState } from './attempt.svelte';

	let { runner, className }: { runner: AttemptRunnerState; className: string } = $props();
	let collapsed = $state(false);

	const hurry = $derived(runner.remainingMs !== null && runner.remainingMs <= 60_000);
	const SyncIcon = $derived(runner.syncStatus === 'offline' ? WifiOff : Wifi);
</script>

<StudyPanel title={className} emoji="📝" bind:collapsed>
	{#snippet rail()}
		<div class="text-center tabular-nums">
			<div class="text-xs font-bold">{formatClock(runner.elapsedMsLocal)}</div>
			{#if runner.remainingMs !== null}
				<div class="text-[10px] text-foreground/50">{formatClock(runner.remainingMs)}</div>
			{/if}
		</div>
		<RadialProgress
			value={runner.answeredCount}
			max={Math.max(1, runner.itemCount)}
			thickness={3}
			label="Questions answered"
			class="text-xs"
		>
			{runner.answeredCount}
		</RadialProgress>
		<SyncIcon
			size={14}
			class={syncStatusIcon(runner.syncStatus)}
			aria-label={syncStatusLabel(runner.syncStatus)}
		/>
		<QuestionAttachmentsSidebar
			questionId={runner.currentItem?.questionId}
			showSolution={false}
			solutionOnlyBehavior="hide"
			collapsed={true}
		/>
	{/snippet}

	<div class="surface p-4">
		<div class="flex items-center gap-2">
			<Clock size={14} class="text-foreground/50" />
			<span class="label-caps">Timer</span>
		</div>
		<div class="mt-1 text-3xl font-bold tabular-nums">{formatClock(runner.elapsedMsLocal)}</div>
		{#if runner.remainingMs !== null}
			<div
				class="mt-1 text-sm tabular-nums {hurry
					? 'font-semibold text-error-ink'
					: 'text-foreground/60'}"
			>
				{formatClock(runner.remainingMs)} remaining
			</div>
		{:else}
			<div class="mt-1 text-xs text-foreground/50">No time limit</div>
		{/if}
	</div>

	<div>
		<div class="mb-2 flex items-center justify-between text-sm text-foreground/70">
			<span>{runner.answeredCount} of {runner.itemCount} answered</span>
			{#if runner.flaggedCount}
				<span class="flex items-center gap-1 text-warning-ink">
					<Flag size={12} />{runner.flaggedCount} flagged
				</span>
			{/if}
		</div>
		<Progress value={runner.answeredCount} max={runner.itemCount} aria-label="Questions answered" />
	</div>

	<div class="flex items-center gap-2 text-xs {syncStatusIcon(runner.syncStatus)}">
		<SyncIcon size={12} />{syncStatusLabel(runner.syncStatus)}
	</div>
	{#if runner.syncError}
		<div class="text-xs text-error-ink">{runner.syncError}</div>
	{/if}

	<QuestionAttachmentsSidebar
		questionId={runner.currentItem?.questionId}
		showSolution={false}
		solutionOnlyBehavior="hide"
		showHiddenNote={true}
	/>
</StudyPanel>
