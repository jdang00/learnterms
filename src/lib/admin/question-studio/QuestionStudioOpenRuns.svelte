<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { formatUsd } from './questionStudioRun';
	import { HARNESS_VERSION, PREVIOUS_VERSION } from '../../../convex/questionStudio/version';
	import { Progress } from '#lib/components/ui/progress/index.js';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import type { FunctionReturnType } from 'convex/server';
	import type { api } from '../../../convex/_generated/api';
	import type { Id } from '../../../convex/_generated/dataModel';
	type OpenRuns = FunctionReturnType<typeof api.questionStudio.jobs.listOpenRuns>;
	const started = new Intl.DateTimeFormat(undefined, {
		month: 'short',
		day: 'numeric',
		hour: 'numeric',
		minute: '2-digit'
	});
	let { runs, onOpen }: { runs: OpenRuns; onOpen: (id: Id<'questionStudioJobs'>) => void } =
		$props();
</script>

{#if runs.length}
	<section class="surface p-4" aria-label="Open runs">
		<div class="mb-3 flex flex-wrap items-baseline justify-between gap-1">
			<h2 class="text-sm font-semibold">
				Open runs <span class="ml-1 text-foreground/60">{runs.length}</span>
			</h2>
			<p class="text-xs text-foreground/60">
				Studio checks for overlap in the module and recent work on the same source in this class.
			</p>
		</div>
		<div class="max-h-64 divide-y divide-border overflow-y-auto">
			{#each runs as run (run.jobId)}
				{@const running = run.status === 'running' || run.status === 'queued'}
				<div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-2 sm:flex">
					<div class="min-w-0 flex-1">
						<p class="truncate text-sm font-medium">{run.module}</p>
						<p class="truncate text-xs text-foreground/60">{run.source}</p>
						<time
							class="text-xs text-muted-foreground"
							datetime={new Date(run.createdAt).toISOString()}>{started.format(run.createdAt)}</time
						>
					</div>
					<div
						class="flex flex-wrap gap-x-2 text-xs text-muted-foreground tabular-nums sm:w-36 sm:flex-col"
					>
						{#if run.harnessVersion === HARNESS_VERSION}
							<span>OpenAI · v38</span>
						{:else if run.harnessVersion === PREVIOUS_VERSION}
							<span>Claude · v37</span>
						{/if}
						{#if run.costUsd !== undefined}
							<span>{run.partialCost ? 'Partial' : 'Est.'} {formatUsd(run.costUsd)}</span>
						{/if}
					</div>
					<div class="min-w-0 shrink-0 text-xs tabular-nums sm:w-28">
						{#if running}
							<span>{run.ready} / {run.requested} drafted</span>
							<Progress
								aria-label="Questions ready"
								class="mt-1.5 h-1"
								value={(100 * run.ready) / run.requested}
							/>
						{:else}
							<span class="text-primary-ink">{run.ready - run.saved - run.skipped} to review</span>
							<p class="text-foreground/60">
								{run.saved} saved{run.skipped ? ` · ${run.skipped} skipped` : ''}
							</p>
						{/if}
					</div>
					<Button
						class="col-start-2 row-span-3 row-start-1"
						size="sm"
						variant="soft"
						tone="neutral"
						aria-label={'Open ' +
							run.module +
							' from ' +
							run.source +
							', ' +
							new Date(run.createdAt).toLocaleString()}
						onclick={() => onOpen(run.jobId)}
					>
						<span class="hidden sm:inline">{running ? 'View' : 'Review'}</span><ArrowRight
							size={14}
						/>
					</Button>
				</div>
			{/each}
		</div>
	</section>
{/if}
