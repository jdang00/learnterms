<script lang="ts">
	import type { StatItem } from './adminStatStrip';
	import { formatDuration, formatTokens, formatUsd, unitPrice } from './questionStudioRun';
	import type { RunTelemetry } from './questionStudioRun';

	const stageNames: Record<string, string> = {
		plan: 'Planning',
		draft: 'Writing',
		audit: 'Blind solution',
		grounding: 'Evidence check',
		coverage: 'Overlap check',
		review: 'Editorial review',
		review_repair: 'Revisions and proof',
		repair: 'Rewriting',
		audit_repair: 'Rechecking',
		probe: 'Answer cues'
	};
	let { telemetry }: { telemetry: RunTelemetry } = $props();

	const items = $derived.by<StatItem[]>(() => {
		const out: StatItem[] = [
			{
				label: 'Drafts',
				value: `${telemetry.drafted}/${telemetry.planned}`,
				fill: telemetry.planned > 0 ? telemetry.drafted / telemetry.planned : 0,
				note: telemetry.secondsPerQuestion
					? `${telemetry.secondsPerQuestion.toFixed(0)}s each`
					: undefined
			},
			{
				label: 'Saved',
				value: String(telemetry.saved),
				note:
					telemetry.costPerSaved !== undefined
						? `${unitPrice(telemetry.costPerSaved)} per save`
						: undefined
			},
			{
				label: 'Assignments',
				value: String(telemetry.attempts ?? telemetry.drafted + telemetry.cut),
				note: telemetry.cut > 0 ? `${telemetry.cut} withheld` : undefined
			},
			{
				label: 'Workers',
				value:
					telemetry.workersTotal === 0
						? '—'
						: telemetry.workersRunning > 0
							? `${telemetry.workersRunning} running`
							: `${telemetry.workersDone}/${telemetry.workersTotal} done`,
				note: telemetry.failedCalls > 0 ? `${telemetry.failedCalls} failed` : undefined
			},
			{
				label: 'Tokens',
				value: formatTokens(telemetry.totalTokens),
				note:
					telemetry.budgetRemainingPercent !== undefined
						? `${telemetry.budgetRemainingPercent}% rate limit left`
						: undefined,
				tone:
					telemetry.budgetRemainingPercent !== undefined && telemetry.budgetRemainingPercent < 15
						? 'warning'
						: undefined
			},
			{
				label: telemetry.costEstimated ? 'Est. spend' : 'Spend',
				value: telemetry.calls
					? `${telemetry.costComplete ? '' : '≥'}${formatUsd(telemetry.costUsd)}`
					: '—',
				note:
					telemetry.costPerDraft !== undefined
						? `${unitPrice(telemetry.costPerDraft)} per draft`
						: telemetry.calls && !telemetry.costComplete
							? 'Partial cost'
							: undefined
			}
		];
		if (telemetry.reservedUsd && telemetry.reservedUsd >= 0.005)
			out.push({
				label: 'Reserved',
				value: formatUsd(telemetry.reservedUsd),
				note: 'Pending usage'
			});
		if (telemetry.stalledForMs)
			out.push({
				label: 'Quiet for',
				value: formatDuration(telemetry.stalledForMs),
				note: 'no activity',
				tone: 'error'
			});
		return out;
	});
</script>

<dl class="divide-y divide-border overflow-hidden surface-sm" aria-label="Run telemetry">
	{#each items as item (item.label)}
		<div class="flex items-center justify-between gap-3 px-3 py-2">
			<dt class="text-xs text-foreground/55">{item.label}</dt>
			<dd class="min-w-0 text-right">
				<span
					class="text-xs font-semibold tabular-nums {item.tone === 'error'
						? 'text-error-ink'
						: item.tone === 'warning'
							? 'text-warning-ink'
							: ''}">{item.value}</span
				>
				{#if item.note}
					<span class="ml-2 text-[11px] text-foreground/45">{item.note}</span>
				{/if}
			</dd>
		</div>
	{/each}
</dl>
{#if telemetry.byStage.length}
	<details class="surface-sm px-3 py-2 text-xs">
		<summary class="cursor-pointer font-medium"
			>Cost by stage · {telemetry.calls} {telemetry.calls === 1 ? 'call' : 'calls'}</summary
		>
		<dl class="mt-2 space-y-2 tabular-nums">
			{#each telemetry.byStage as stage (stage.stage)}
				<div class="flex justify-between gap-2">
					<dt>
						{stageNames[stage.stage] ?? stage.stage}
						<span class="text-foreground/60">· {stage.calls}</span>
					</dt>
					<dd>{stage.costKnownCalls < stage.calls ? '≥' : ''}{formatUsd(stage.costUsd)}</dd>
				</div>
			{/each}
		</dl>
		<p class="mt-3 leading-relaxed text-foreground/65">
			Generation estimates exclude source mapping and retrieval. Check the provider dashboard for
			billed spend.
		</p>
	</details>
{/if}
