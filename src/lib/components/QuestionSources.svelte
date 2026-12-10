<script lang="ts">
	import { tick } from 'svelte';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import FileText from '@lucide/svelte/icons/file-text';
	import Files from '@lucide/svelte/icons/files';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import X from '@lucide/svelte/icons/x';
	import { useConvexClient } from 'convex-svelte';
	import { api } from '../../convex/_generated/api';
	import type { Id } from '../../convex/_generated/dataModel';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import * as HoverCard from '#lib/components/ui/hover-card/index.js';
	import {
		pageRuns,
		runLabel,
		sourceDisplayTitle,
		type CitedSource
	} from '#lib/utils/questionSources.js';

	interface Props {
		sources: CitedSource[];
		/** Editing shows every document and page, each with its own controls. */
		onRemovePage?: (documentId: Id<'contentLib'>, page: number) => void;
		onEditDocument?: (source: CitedSource) => void;
		onRemoveDocument?: (documentId: Id<'contentLib'>) => void;
		disabled?: boolean;
	}
	let {
		sources,
		onRemovePage,
		onEditDocument,
		onRemoveDocument,
		disabled = false
	}: Props = $props();

	// Inline, a reader sees this much; the rest is one click away in the sources dialog.
	const INLINE_DOCUMENTS = 2;
	const INLINE_RUNS = 4;

	const client = useConvexClient();
	const uid = $props.id();
	const editing = $derived(Boolean(onRemovePage || onEditDocument || onRemoveDocument));
	let opening = $state<string | null>(null);
	let error = $state('');
	let allOpen = $state(false);

	type Run = { start: number; end: number; label: string; quotes: Array<[number, string]> };
	const documents = $derived(
		sources.map((source) => {
			const quotesOn = (page: number) =>
				source.sourceCitations
					.filter((citation) => citation.pageNumber === page && citation.quote)
					.map((citation): [number, string] => [page, citation.quote!]);
			// Editing keeps one chip per page so each can be removed.
			const runs: Run[] = (
				editing
					? source.sourcePageNumbers.map((page) => ({ start: page, end: page }))
					: pageRuns(source.sourcePageNumbers)
			).map((run) => ({
				...run,
				label: runLabel(run),
				quotes: Array.from({ length: run.end - run.start + 1 }, (_, i) =>
					quotesOn(run.start + i)
				).flat()
			}));
			return { source, title: sourceDisplayTitle(source.sourceTitle) || 'Source', runs };
		})
	);
	const shown = $derived(editing ? documents : documents.slice(0, INLINE_DOCUMENTS));
	const hiddenCount = $derived(documents.length - shown.length);

	$effect(() => {
		void sources;
		error = '';
	});

	async function showAll(documentId?: string) {
		allOpen = true;
		if (!documentId) return;
		await tick();
		document
			.getElementById(`${uid}-${documentId}`)
			?.scrollIntoView({ block: 'start', behavior: 'smooth' });
	}

	async function openSource(documentId: Id<'contentLib'>, pageNumber: number) {
		if (opening !== null) return;
		error = '';
		const sourceWindow = window.open('about:blank', '_blank');
		if (!sourceWindow) {
			error = 'Allow pop-ups to open the source PDF.';
			return;
		}
		sourceWindow.opener = null;
		opening = `${documentId}:${pageNumber}`;
		try {
			const url = await client.query(api.r2Documents.getDocumentUrl, { documentId });
			sourceWindow.location.replace(`${url.split('#')[0]}#page=${pageNumber}`);
		} catch (cause) {
			sourceWindow.close();
			error = cause instanceof Error ? cause.message : 'Unable to open the source PDF.';
		} finally {
			opening = null;
		}
	}
</script>

{#snippet pageChip(documentId: Id<'contentLib'>, title: string, run: Run, props = {})}
	<Button
		{...props}
		variant="ghost"
		tone="neutral"
		size="xs"
		class="gap-1.5 border-border font-mono font-normal"
		disabled={opening !== null}
		aria-label={run.start === run.end
			? `Open ${title} at page ${run.start} in a new tab`
			: `Open ${title} at page ${run.start} (cites pages ${run.start}–${run.end}) in a new tab`}
		onclick={() => openSource(documentId, run.start)}
	>
		{#if opening === `${documentId}:${run.start}`}<Spinner class="size-3" />{:else}<FileText
				size={12}
			/>{/if}
		{run.label}<ExternalLink size={11} />
	</Button>
{/snippet}

{#snippet quoteList(run: Run)}
	{#each run.quotes as [page, quote], i (i)}
		<p class="whitespace-pre-line">
			{#if run.start !== run.end}<span class="font-mono text-foreground/50">p. {page}</span><br
				/>{/if}{quote}
		</p>
	{/each}
{/snippet}

{#if documents.length}
	<div class="mt-3 flex flex-col gap-3 border-t border-border pt-3">
		{#each shown as { source, title, runs } (source.sourceDocumentId)}
			{@const id = source.sourceDocumentId}
			{@const visibleRuns = editing ? runs : runs.slice(0, INLINE_RUNS)}
			<div>
				<div class="mb-2 flex items-start gap-1.5 text-xs font-medium text-foreground/60">
					<FileText size={12} class="mt-0.5 shrink-0" />
					<span class="min-w-0 flex-1 break-words">{title}</span>
					{#if onEditDocument}
						<Button
							variant="ghost"
							tone="neutral"
							size="xs"
							shape="circle"
							tooltip="Edit pages"
							aria-label={`Edit pages from ${title}`}
							{disabled}
							onclick={() => onEditDocument?.(source)}><Pencil size={11} /></Button
						>
					{/if}
					{#if onRemoveDocument}
						<Button
							variant="ghost"
							tone="neutral"
							size="xs"
							shape="circle"
							tooltip="Remove document"
							aria-label={`Remove ${title}`}
							{disabled}
							onclick={() => onRemoveDocument?.(id)}><Trash2 size={11} /></Button
						>
					{/if}
				</div>
				<div role="group" aria-label={`Pages cited from ${title}`} class="flex flex-wrap gap-2">
					{#each visibleRuns as run (run.start)}
						<div class="flex items-center gap-0.5">
							{#if run.quotes.length}
								<HoverCard.Root openDelay={80} closeDelay={120}>
									<HoverCard.Trigger>
										{#snippet child({ props })}
											{@render pageChip(id, title, run, props)}
										{/snippet}
									</HoverCard.Trigger>
									<HoverCard.Content
										align="start"
										collisionPadding={12}
										class="w-96 max-w-[calc(100vw-1.5rem)] p-3 text-left"
									>
										<p class="text-xs font-semibold text-foreground">
											{title} · <span class="font-mono">{run.label}</span>
										</p>
										<div
											class="mt-2 max-h-48 space-y-2 overflow-y-auto text-xs leading-relaxed text-foreground/75"
										>
											{@render quoteList(run)}
										</div>
									</HoverCard.Content>
								</HoverCard.Root>
							{:else}
								{@render pageChip(id, title, run)}
							{/if}
							{#if onRemovePage}
								<Button
									variant="ghost"
									tone="neutral"
									size="xs"
									shape="circle"
									aria-label={`Remove page ${run.start} of ${title}`}
									{disabled}
									onclick={() => onRemovePage?.(id, run.start)}><X size={11} /></Button
								>
							{/if}
						</div>
					{/each}
					{#if runs.length > visibleRuns.length}
						<Button
							variant="ghost"
							tone="neutral"
							size="xs"
							class="font-mono font-normal text-foreground/60"
							aria-label={`Show all ${runs.length} page references from ${title}`}
							onclick={() => showAll(id)}>+{runs.length - visibleRuns.length}</Button
						>
					{/if}
				</div>
			</div>
		{/each}

		{#if hiddenCount > 0}
			<Button
				variant="ghost"
				tone="neutral"
				size="xs"
				class="self-start text-foreground/70"
				onclick={() => showAll()}
			>
				<Files size={12} />+{hiddenCount} more {hiddenCount === 1 ? 'document' : 'documents'}
			</Button>
		{/if}
		{#if error}<p class="text-xs text-error-ink" role="alert">{error}</p>{/if}
	</div>

	<Dialog.Root bind:open={allOpen}>
		<Dialog.Content sheet class="flex max-h-[85vh] flex-col gap-4 sm:max-w-xl">
			<Dialog.Header>
				<Dialog.Title>Sources · {documents.length}</Dialog.Title>
			</Dialog.Header>
			<Dialog.CornerClose />
			<div class="-mx-1 min-h-0 flex-1 space-y-3 overflow-y-auto px-1 pb-1">
				{#each documents as { source, title, runs } (source.sourceDocumentId)}
					{@const id = source.sourceDocumentId}
					<section id={`${uid}-${id}`} class="surface-sm scroll-mt-2 p-3">
						<h3 class="mb-2 flex items-start gap-1.5 text-sm font-medium text-foreground">
							<FileText size={14} class="mt-0.5 shrink-0 text-foreground/50" />
							<span class="break-words">{title}</span>
						</h3>
						<div class="flex flex-wrap gap-2">
							{#each runs as run (run.start)}
								{@render pageChip(id, title, run)}
							{/each}
						</div>
						{#if runs.some((run) => run.quotes.length)}
							<div
								class="mt-3 space-y-2 border-l-2 border-border pl-3 text-xs leading-relaxed text-foreground/75"
							>
								{#each runs.filter((run) => run.quotes.length) as run (run.start)}
									{#each run.quotes as [page, quote], i (i)}
										<p class="whitespace-pre-line">
											<span class="font-mono text-foreground/50">p. {page}</span><br />{quote}
										</p>
									{/each}
								{/each}
							</div>
						{/if}
					</section>
				{/each}
			</div>
			{#if error}<p class="text-xs text-error-ink" role="alert">{error}</p>{/if}
		</Dialog.Content>
	</Dialog.Root>
{/if}
