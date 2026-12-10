<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import Play from '@lucide/svelte/icons/play';
	import * as Alert from '#lib/components/ui/alert/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import ModuleShelf from './ModuleShelf.svelte';
	import RecentTests, { type RecentAttempt } from './RecentTests.svelte';
	import TestSentence from './TestSentence.svelte';
	import { QUESTION_TYPES, type PoolSummary, type TestBuilderState } from './testBuilder.svelte.js';

	let {
		builder,
		summary,
		summaryLoading = false,
		attempts = [],
		backHref,
		backLabel,
		starting = false,
		error = null,
		onStart
	}: {
		builder: TestBuilderState;
		summary: PoolSummary | undefined;
		summaryLoading?: boolean;
		attempts?: RecentAttempt[];
		backHref: string;
		backLabel: string;
		starting?: boolean;
		error?: string | null;
		onStart: (questionCount: number) => void;
	} = $props();

	const pool = $derived(builder.pool(summary));
	const noModules = $derived(builder.selectedModuleIds.length === 0);
	const canStart = $derived(!starting && !summaryLoading && pool.effective > 0);
	const typeCounts = $derived(
		QUESTION_TYPES.filter((type) => builder.types.includes(type.value)).map((type) => ({
			label: type.label,
			count: summary?.byType.find((row) => row.questionType === type.value)?.count ?? 0
		}))
	);

	function start() {
		if (canStart) onStart(pool.effective);
	}
</script>

<div class="@container flex h-full flex-col">
	<div class="min-h-0 flex-1 overflow-y-auto overscroll-contain">
		<div
			class="mx-auto flex max-w-5xl flex-col gap-6 px-4 pt-5 pb-10 @2xl:gap-8 @2xl:px-6 @2xl:pt-8 @5xl:px-8"
		>
			<header class="flex items-end justify-between gap-3">
				<div class="min-w-0">
					<!-- eslint-disable svelte/no-navigation-without-resolve -- the page resolves backHref -->
					<a
						href={backHref}
						class="inline-flex max-w-full items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
					>
						<ChevronLeft class="size-4 shrink-0" />
						<span class="truncate">{backLabel}</span>
					</a>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
					<h1 class="title-page mt-1">New test</h1>
				</div>
				<RecentTests {builder} {attempts} />
			</header>

			<section class="flex flex-col gap-4" aria-label="Test settings">
				<TestSentence {builder} {summary} />

				<div class="flex flex-wrap items-center gap-x-5 gap-y-3">
					<Button
						size="lg"
						class="hidden @2xl:inline-flex"
						loading={starting}
						disabled={!canStart}
						onclick={start}
					>
						<Play class="fill-current" />
						Start test
					</Button>
					<p
						class="flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-muted-foreground transition-opacity tabular-nums"
						class:opacity-50={summaryLoading}
						aria-live="polite"
					>
						{#if noModules}
							<span class="text-warning-ink">Pick at least one module.</span>
						{:else if summary && pool.eligible === 0}
							<span class="text-warning-ink"
								>Nothing matches. Try all questions or more modules.</span
							>
						{:else if summary}
							<span class={pool.capped ? 'text-warning-ink' : 'text-foreground'}>
								{pool.capped ? `Only ${pool.eligible} match` : `${pool.eligible} match`}
							</span>
							{#each typeCounts as type (type.label)}
								<span>{type.label} {type.count}</span>
							{/each}
						{/if}
					</p>
				</div>

				{#if error}
					<Alert.Root tone="error" class="max-w-xl">
						<CircleAlert />
						<Alert.Title>{error}</Alert.Title>
					</Alert.Root>
				{/if}
			</section>

			<div class="border-t border-border pt-6">
				<ModuleShelf {builder} />
			</div>
		</div>
	</div>

	<div
		class="flex shrink-0 items-center gap-3 border-t border-border bg-background px-4 pt-3 @2xl:hidden"
		style="padding-bottom: max(0.75rem, env(safe-area-inset-bottom));"
	>
		<div class="min-w-0 flex-1 text-sm leading-tight">
			<div class="font-mono font-semibold tabular-nums">
				{pool.effective}
				{pool.effective === 1 ? 'question' : 'questions'}
			</div>
			<div class="text-xs text-muted-foreground">
				{builder.timed ? `${builder.minutes} min` : 'Untimed'}, {builder.pass}% to pass
			</div>
		</div>
		<Button size="lg" class="shrink-0" loading={starting} disabled={!canStart} onclick={start}>
			<Play class="fill-current" />
			Start test
		</Button>
	</div>
</div>
