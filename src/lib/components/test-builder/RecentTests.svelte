<script lang="ts">
	import History from '@lucide/svelte/icons/history';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Popover from '#lib/components/ui/popover/index.js';
	import type { AttemptConfig, TestBuilderState } from './testBuilder.svelte.js';

	export type RecentAttempt = {
		_id: string;
		status: 'in_progress' | 'submitted' | 'timed_out' | 'abandoned';
		startedAt: number;
		href: string;
		configSnapshot: AttemptConfig & { questionCountActual: number };
		progressCounters?: { answeredCount: number };
		resultSummary?: { scorePct: number; passed: boolean };
	};

	let { builder, attempts }: { builder: TestBuilderState; attempts: RecentAttempt[] } = $props();

	let open = $state(false);
	const shown = $derived(attempts.slice(0, 6));
	const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

	function describe(attempt: RecentAttempt) {
		const config = attempt.configSnapshot;
		const source =
			config.sourceFilter === 'flagged'
				? ' flagged'
				: config.sourceFilter === 'incomplete'
					? ' new'
					: '';
		return `${builder.describeModules(config.moduleIds).text}, ${config.questionCountActual}${source} questions`;
	}

	function retake(attempt: RecentAttempt) {
		builder.applyAttempt(attempt.configSnapshot);
		open = false;
	}
</script>

{#if shown.length > 0}
	<Popover.Root bind:open>
		<Popover.Trigger>
			{#snippet child({ props })}
				<Button {...props} size="sm" variant="outline" tone="neutral">
					<History />
					Recent
					<span class="font-mono text-xs text-muted-foreground">{attempts.length}</span>
				</Button>
			{/snippet}
		</Popover.Trigger>
		<Popover.Content align="end" class="w-80 gap-0 p-1.5">
			{#each shown as attempt (attempt._id)}
				{@const live = attempt.status === 'in_progress'}
				<div class="flex items-center gap-1 rounded-2xl hover:bg-muted">
					<!-- eslint-disable svelte/no-navigation-without-resolve -- the page resolves each href -->
					<a
						href={attempt.href}
						class="flex min-w-0 flex-1 items-center gap-3 rounded-2xl py-2 pl-3 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60"
					>
						{#if live}
							<span class="w-11 shrink-0 font-mono text-xs font-semibold text-warning-ink">
								{attempt.progressCounters?.answeredCount ?? 0}/{attempt.configSnapshot
									.questionCountActual}
							</span>
						{:else if attempt.resultSummary}
							<span
								class="w-11 shrink-0 font-mono text-xs font-semibold {attempt.resultSummary.passed
									? 'text-success-ink'
									: 'text-error-ink'}"
							>
								{attempt.resultSummary.scorePct}%
							</span>
						{:else}
							<span class="w-11 shrink-0 font-mono text-xs text-muted-foreground">—</span>
						{/if}
						<span class="min-w-0 flex-1 truncate">{describe(attempt)}</span>
						<span class="shrink-0 text-xs text-muted-foreground">
							{live ? 'Resume' : dateFormat.format(attempt.startedAt)}
						</span>
					</a>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
					{#if !live}
						<Button
							size="sm"
							shape="circle"
							variant="ghost"
							tone="neutral"
							tooltip="Use these settings"
							tooltipSide="left"
							aria-label="Use these settings"
							onclick={() => retake(attempt)}
						>
							<RotateCcw />
						</Button>
					{:else}
						<span class="w-8 shrink-0"></span>
					{/if}
				</div>
			{/each}
		</Popover.Content>
	</Popover.Root>
{/if}
