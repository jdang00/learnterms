<script lang="ts" module>
	import type { Doc } from '../../../../convex/_generated/dataModel';

	export type AssistRunView = Pick<
		Doc<'questionAssistRuns'>,
		'status' | 'steps' | 'result' | 'error' | 'startedAt' | 'finishedAt' | 'model' | 'costUsd'
	> & { hadRationale?: boolean };
</script>

<script lang="ts">
	// One line in the options header, so the form never shifts. Clicking it opens a details card
	// that stays open until it is closed.
	import * as Trace from '#lib/components/ui/trace/index.js';
	import * as Marker from '#lib/components/ui/marker/index.js';
	import * as Popover from '#lib/components/ui/popover/index.js';
	import * as Alert from '#lib/components/ui/alert/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { Tip } from '#lib/components/ui/tooltip/index.js';
	import type { LucideIcon } from '@lucide/svelte';
	import Search from '@lucide/svelte/icons/search';
	import BookOpen from '@lucide/svelte/icons/book-open';
	import PenLine from '@lucide/svelte/icons/pen-line';
	import ShieldCheck from '@lucide/svelte/icons/shield-check';
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import Check from '@lucide/svelte/icons/check';
	import Undo2 from '@lucide/svelte/icons/undo-2';
	import X from '@lucide/svelte/icons/x';

	let {
		run,
		error = null,
		onUndo,
		onDismiss,
		onRetry,
		open = $bindable(false)
	}: {
		/** Null while the run is being created. */
		run: AssistRunView | null;
		error?: string | null;
		onUndo?: () => void;
		onDismiss: () => void;
		onRetry?: () => void;
		/** The details card. */
		open?: boolean;
	} = $props();

	const icons: Record<AssistRunView['steps'][number]['kind'], LucideIcon> = {
		search: Search,
		read: BookOpen,
		write: PenLine,
		check: ShieldCheck
	};

	const running = $derived(!error && (!run || run.status === 'running'));
	const failure = $derived(error ?? (run?.status === 'failed' ? run.error : null));
	const result = $derived(run?.status === 'done' ? run.result : undefined);
	// Older runs stored one source.
	const drafted = $derived(result?.sources ?? (result?.source ? [result.source] : []));
	const seconds = $derived(
		run?.finishedAt ? Math.max(1, Math.round((run.finishedAt - run.startedAt) / 1000)) : null
	);
	const current = $derived(
		run?.steps.findLast((step) => step.status === 'active') ?? run?.steps.at(-1)
	);
	const CurrentIcon = $derived(current ? icons[current.kind] : Search);

	// claude-sonnet-5-5 → Sonnet 5.5
	function modelName(id?: string) {
		const match = id?.match(/^claude-([a-z]+)-(\d+)-(\d+)/);
		if (!match) return id;
		const [, family, major, minor] = match;
		return `${family[0].toUpperCase()}${family.slice(1)} ${major}.${minor}`;
	}
	const meta = $derived(
		[
			modelName(run?.model),
			seconds ? `${seconds} s` : null,
			run?.costUsd
				? `$${run.costUsd < 0.01 ? run.costUsd.toFixed(4) : run.costUsd.toFixed(3)}`
				: null
		]
			.filter(Boolean)
			.join(' · ')
	);

	const rationaleAction = $derived.by(() => {
		if (!result) return '';
		if (result.rationaleMode === 'keep') return 'Left yours as it was';
		if (result.rationaleMode === 'append') return 'Continued yours from where it stopped';
		return run?.hadRationale ? 'Rewrote it following your note' : 'Wrote a new one';
	});
	const coverage = $derived(
		result?.coverage === 'none'
			? 'Not found in the course material. Check the facts before saving.'
			: result?.coverage === 'partial'
				? 'Only partly covered by the course material. Check anything it doesn’t cite.'
				: null
	);
	const unverified = $derived(new Set(result?.unverifiedQuotes ?? []));
	const quotes = $derived(result ? (result.quotes ?? result.unverifiedQuotes) : []);
	const hasWarning = $derived(Boolean(coverage) || unverified.size > 0);
	const pageLabel = (pages: number[]) =>
		pages.length === 1 ? `p. ${pages[0]}` : `pp. ${pages.join(', ')}`;
</script>

{#snippet dismiss()}
	<Button
		variant="ghost"
		tone="neutral"
		size="xs"
		shape="circle"
		aria-label="Dismiss"
		onclick={onDismiss}><X size={14} /></Button
	>
{/snippet}

{#snippet steps(list: AssistRunView['steps'])}
	<Trace.Root class="gap-2.5">
		{#if list.length === 0}
			<Trace.Line status="running" class="text-xs">
				<Trace.Icon><Search class="size-3.5" /></Trace.Icon>
				<Trace.Title>Searching course material</Trace.Title>
			</Trace.Line>
		{/if}
		{#each list as step (step.id)}
			{@const Icon = icons[step.kind]}
			<div class="flex min-w-0 flex-col gap-1">
				<Trace.Line
					class="text-xs"
					status={step.status === 'active'
						? 'running'
						: step.status === 'error'
							? 'error'
							: undefined}
				>
					<Trace.Icon><Icon class="size-3.5" /></Trace.Icon>
					<Trace.Title>{step.label}</Trace.Title>
					{#if step.detail && !step.items?.length}
						<Trace.Description class="min-w-0 truncate">{step.detail}</Trace.Description>
					{/if}
				</Trace.Line>
				{#if step.items?.length}
					<ul class="ml-6 space-y-0.5 text-xs text-muted-foreground">
						{#each step.items as item, i (i)}
							<li class="break-words">{item}</li>
						{/each}
					</ul>
				{/if}
			</div>
		{/each}
	</Trace.Root>
{/snippet}

<div class="flex min-w-0 items-center justify-end gap-1" aria-live="polite">
	{#if failure}
		<Tip label={failure} class="min-w-0">
			<Marker.Root role="alert" class="min-w-0 text-xs text-error-ink">
				<Marker.Icon><TriangleAlert class="size-3.5" /></Marker.Icon>
				<Marker.Content class="truncate">{failure}</Marker.Content>
			</Marker.Root>
		</Tip>
		{#if onRetry}
			<Button variant="ghost" tone="neutral" size="xs" onclick={onRetry}>Try again</Button>
		{/if}
		{@render dismiss()}
	{:else}
		<Popover.Root bind:open>
			<Popover.Trigger
				class="min-w-0 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
			>
				<Trace.Line status={running ? 'running' : undefined} class="text-xs">
					{#if running}
						<Trace.Icon><CurrentIcon class="size-3.5" /></Trace.Icon>
						<Trace.Title>{current?.label ?? 'Searching course material'}</Trace.Title>
						<Trace.Icon><Spinner class="size-3" /></Trace.Icon>
					{:else if result}
						<Trace.Icon>
							{#if hasWarning}
								<TriangleAlert class="size-3.5 text-warning" />
							{:else}
								<Sparkles class="size-3.5" />
							{/if}
						</Trace.Icon>
						<Trace.Title>
							{drafted.length
								? `Drafted from ${drafted[0].sourceTitle}${drafted.length > 1 ? ` +${drafted.length - 1}` : ''}`
								: 'Drafted'}
						</Trace.Title>
						{#if seconds}<Trace.Description>{seconds} s</Trace.Description>{/if}
					{/if}
				</Trace.Line>
			</Popover.Trigger>
			<Popover.Content
				align="end"
				class="w-[26rem] max-w-[calc(100vw-2rem)] gap-0 p-0"
				interactOutsideBehavior="ignore"
				trapFocus={false}
				onOpenAutoFocus={(event) => event.preventDefault()}
			>
				<header class="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
					<div class="min-w-0">
						<p class="text-sm font-semibold">{running ? 'Drafting' : 'AI draft'}</p>
						{#if meta}<p class="text-xs text-muted-foreground tabular-nums">{meta}</p>{/if}
					</div>
					<Button
						variant="ghost"
						tone="neutral"
						size="xs"
						shape="circle"
						aria-label="Close details"
						onclick={() => (open = false)}><X size={14} /></Button
					>
				</header>

				<div class="max-h-[min(32rem,70vh)] space-y-4 overflow-y-auto px-4 py-3">
					{#if coverage}
						<Alert.Root tone="warning" class="px-3 py-2 text-xs">
							<TriangleAlert />
							<Alert.Description>{coverage}</Alert.Description>
						</Alert.Root>
					{/if}

					{#if result}
						<section class="space-y-2">
							<h3 class="label-caps">Added</h3>
							<dl class="grid grid-cols-[5rem_1fr] gap-x-3 gap-y-2 text-sm">
								{#if result.distractors.length}
									<dt class="text-muted-foreground">
										{result.distractors.length === 1 ? 'Option' : 'Options'}
									</dt>
									<dd>
										<ul class="space-y-0.5">
											{#each result.distractors as option, i (i)}
												<li>{option}</li>
											{/each}
										</ul>
									</dd>
								{/if}
								<dt class="text-muted-foreground">Rationale</dt>
								<dd>{rationaleAction}</dd>
								<dt class="text-muted-foreground">
									{drafted.length > 1 ? 'Sources' : 'Source'}
								</dt>
								<dd>
									{#if drafted.length}
										<ul class="space-y-0.5">
											{#each drafted as source (source.sourceDocumentId)}
												<li>
													{source.sourceTitle}
													<span class="text-muted-foreground"
														>· {pageLabel(source.sourcePageNumbers)}</span
													>
												</li>
											{/each}
										</ul>
									{:else}
										<span class="text-muted-foreground">None found</span>
									{/if}
								</dd>
							</dl>
						</section>

						{#if quotes.length}
							<section class="space-y-2">
								<h3 class="label-caps">Quoted</h3>
								<ul class="space-y-1.5 text-sm">
									{#each quotes as quote, i (i)}
										{@const matched = !unverified.has(quote)}
										<li class="flex gap-2">
											{#if matched}
												<Check class="mt-0.5 size-3.5 shrink-0 text-success-ink" />
											{:else}
												<TriangleAlert class="mt-0.5 size-3.5 shrink-0 text-warning-ink" />
											{/if}
											<span>
												“{quote}”
												{#if !matched}
													<span class="text-xs text-warning-ink"
														>Not word for word in the material</span
													>
												{/if}
											</span>
										</li>
									{/each}
								</ul>
							</section>
						{/if}
					{/if}

					<section class="space-y-2">
						<h3 class="label-caps">Steps</h3>
						{@render steps(run?.steps ?? [])}
					</section>
				</div>
			</Popover.Content>
		</Popover.Root>
		{#if result}
			{#if onUndo}
				<Button variant="ghost" tone="neutral" size="xs" onclick={onUndo}>
					<Undo2 size={12} />Undo
				</Button>
			{/if}
			{@render dismiss()}
		{/if}
	{/if}
</div>
