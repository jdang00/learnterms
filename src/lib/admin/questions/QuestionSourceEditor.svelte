<script lang="ts">
	import { onDestroy, onMount, tick } from 'svelte';
	import Plus from '@lucide/svelte/icons/plus';
	import X from '@lucide/svelte/icons/x';
	import { useConvexClient, useQuery } from 'convex-svelte';
	import { api } from '../../../convex/_generated/api';
	import type { Doc, Id } from '../../../convex/_generated/dataModel';
	import { MAX_SOURCE_DOCUMENTS, type CitedSource } from '#lib/utils/questionSources.js';
	import QuestionSources from '#lib/components/QuestionSources.svelte';
	import RagDocumentBrowser from '../source/RagDocumentBrowser.svelte';
	import QuestionStudioPagePicker from '../question-studio/QuestionStudioPagePicker.svelte';
	import type { SourcePreviewBatch } from '../source/sourceContext';
	import { createSourcePreviewCache } from '../source/sourcePreviewCache';
	import { createSourcePdf, warmPdfRenderer, type SourcePdfResource } from '../source/sourcePdf';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';

	let {
		moduleId,
		sources,
		onChange,
		disabled = false
	}: {
		moduleId: Id<'module'>;
		sources: CitedSource[];
		onChange: (sources: CitedSource[]) => void;
		disabled?: boolean;
	} = $props();
	const client = useConvexClient();
	const module = useQuery(api.module.getModuleById, () => ({ id: moduleId }));
	const documents = useQuery(api.contentLib.getR2DocumentsByCohort, () =>
		module.data?.cohortId ? { cohortId: module.data.cohortId } : 'skip'
	);
	const previews = createSourcePreviewCache((id) =>
		client.action(api.questionStudio.context.getSourcePages, { documentId: id as Id<'contentLib'> })
	);
	// Resources are bookkeeping, not render state; two PDFs are retained for quick document switching.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const pdfs = new Map<string, { revision: number; resource: SourcePdfResource }>();
	let pdfResource = $state.raw<SourcePdfResource>();

	function getPdf(id: Id<'contentLib'>, revision: number) {
		const cached = pdfs.get(id);
		if (cached?.revision === revision) return cached.resource;
		cached?.resource.destroy();
		const resource = createSourcePdf(() =>
			client.query(api.r2Documents.getDocumentUrl, { documentId: id })
		);
		pdfs.delete(id);
		pdfs.set(id, { revision, resource });
		while (pdfs.size > 2) {
			const oldest = [...pdfs.keys()].find((key) => key !== id && key !== documentId);
			if (!oldest) break;
			pdfs.get(oldest)?.resource.destroy();
			pdfs.delete(oldest);
		}
		void resource.promise.catch(() => {
			if (pdfs.get(id)?.resource === resource) pdfs.delete(id);
			resource.destroy();
		});
		return resource;
	}
	function warmDocument(doc: Doc<'contentLib'>) {
		const revision = doc.metadata?.indexedAt;
		if (revision !== undefined) void previews.get(doc._id, revision).catch(() => {});
	}

	let documentOpen = $state(false);
	let documentId = $state<Id<'contentLib'> | null>(null);
	let documentTitle = $state('');
	let preview = $state<SourcePreviewBatch | null>(null);
	let pages = $state<number[]>([]);
	let pagesOpen = $state(false);
	let loading = $state(false);
	let error = $state('');
	let request = 0;
	const recentDocumentKey = $derived(`manual-source-document:${moduleId}`);
	let recentDocumentId = $state<Id<'contentLib'> | null>(null);
	onMount(() => {
		recentDocumentId = sessionStorage.getItem(recentDocumentKey) as Id<'contentLib'> | null;
	});
	onDestroy(() => {
		request++;
		previews.clear();
		for (const { resource } of pdfs.values()) resource.destroy();
		pdfs.clear();
	});

	async function chooseDocument(id: Id<'contentLib'>, title: string, showBrowserOnFailure = false) {
		const version = ++request;
		loading = true;
		error = '';
		try {
			const revision = documents.data?.find((doc) => doc._id === id)?.metadata?.indexedAt;
			const resource = getPdf(id, revision ?? 0);
			const result =
				revision === undefined
					? await client.action(api.questionStudio.context.getSourcePages, { documentId: id })
					: await previews.get(id, revision);
			if (version !== request) return;
			documentId = id;
			pdfResource = resource;
			documentTitle = title;
			pages = [
				...(sources.find((source) => source.sourceDocumentId === id)?.sourcePageNumbers ?? [])
			];
			preview = result;
			recentDocumentId = id;
			sessionStorage.setItem(recentDocumentKey, id);
			documentOpen = false;
			pagesOpen = true;
		} catch (cause) {
			if (version === request) {
				error = cause instanceof Error ? cause.message : 'Could not load source pages.';
				if (showBrowserOnFailure) documentOpen = true;
			}
		} finally {
			if (version === request) loading = false;
		}
	}
	function cancelDocument() {
		request++;
		loading = false;
		documentOpen = false;
	}
	function openSource() {
		error = '';
		warmPdfRenderer();
		const recentDocument = documents.data?.find(
			(doc) =>
				doc._id === recentDocumentId &&
				doc.metadata?.storageProvider === 'r2' &&
				(doc.metadata?.ingestionStatus === 'indexed' ||
					doc.metadata?.ingestionStatus === 'mapped') &&
				Boolean(doc.metadata?.ragEntryId)
		);
		if (recentDocument) {
			void chooseDocument(recentDocument._id, recentDocument.title, true);
		} else {
			documentOpen = true;
		}
	}
	async function changeDocument() {
		pagesOpen = false;
		await tick();
		documentOpen = true;
	}
	function addDocument() {
		if (sources.length) {
			error = '';
			warmPdfRenderer();
			documentOpen = true;
		} else {
			openSource();
		}
	}
	function applyPages() {
		if (!documentId) return;
		const id = documentId;
		const sorted = [...pages].sort((a, b) => a - b);
		const cited = sources.some((source) => source.sourceDocumentId === id);
		if (!sorted.length) {
			if (cited) onChange(sources.filter((source) => source.sourceDocumentId !== id));
			return;
		}
		if (cited) {
			onChange(
				sources.map((source) =>
					source.sourceDocumentId === id
						? {
								...source,
								sourcePageNumbers: sorted,
								sourceCitations: source.sourceCitations.filter((citation) =>
									sorted.includes(citation.pageNumber)
								)
							}
						: source
				)
			);
			return;
		}
		if (sources.length >= MAX_SOURCE_DOCUMENTS) {
			error = `Questions can cite up to ${MAX_SOURCE_DOCUMENTS} documents.`;
			return;
		}
		onChange([
			...sources,
			{
				sourceDocumentId: id,
				sourceTitle: documentTitle,
				sourcePageNumbers: sorted,
				sourceCitations: []
			}
		]);
	}
</script>

<div class="mt-3">
	<div class="flex flex-wrap items-center gap-2">
		<span class="text-xs font-medium text-foreground/60"
			>Sources <span class="font-normal text-foreground/40">(optional)</span></span
		>
		<Button
			variant="ghost"
			tone="neutral"
			size="xs"
			disabled={disabled ||
				!module.data?.cohortId ||
				loading ||
				sources.length >= MAX_SOURCE_DOCUMENTS}
			title={sources.length >= MAX_SOURCE_DOCUMENTS
				? `Questions can cite up to ${MAX_SOURCE_DOCUMENTS} documents.`
				: undefined}
			onclick={addDocument}
		>
			<Plus size={12} />{sources.length ? 'Add document' : 'Add source'}
		</Button>
	</div>
	{#if loading}<p class="mt-2 text-xs text-foreground/50" role="status">
			Loading source pages…
		</p>{/if}
	{#if error}<p class="mt-2 text-xs text-error-ink" role="alert">{error}</p>{/if}
	<QuestionSources
		{sources}
		{disabled}
		onEditDocument={(source) => chooseDocument(source.sourceDocumentId, source.sourceTitle)}
		onRemoveDocument={(id) => onChange(sources.filter((source) => source.sourceDocumentId !== id))}
		onRemovePage={(id, page) =>
			onChange(
				sources.flatMap((source) => {
					if (source.sourceDocumentId !== id) return [source];
					const remaining = source.sourcePageNumbers.filter((number) => number !== page);
					return remaining.length
						? [
								{
									...source,
									sourcePageNumbers: remaining,
									sourceCitations: source.sourceCitations.filter(
										(citation) => citation.pageNumber !== page
									)
								}
							]
						: [];
				})
			)}
	/>
</div>

<Dialog.Root
	open={documentOpen}
	onOpenChange={(o) => {
		if (!o) cancelDocument();
	}}
>
	<Dialog.Content
		class="flex h-[72vh] w-full flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-2xl"
		showCloseButton={false}
	>
		<header class="flex items-center justify-between border-b border-border px-4 py-3">
			<div>
				<Dialog.Title class="text-sm font-semibold">Choose a source document</Dialog.Title>
				<p class="text-xs text-foreground/50">Find the pages that support your rationale.</p>
			</div>
			<Button
				variant="ghost"
				tone="neutral"
				size="sm"
				shape="circle"
				aria-label="Close source documents"
				onclick={cancelDocument}><X size={16} /></Button
			>
		</header>
		{#if error}<p class="px-4 py-2 text-xs text-error-ink" role="alert">{error}</p>{/if}
		{#if loading}<p class="px-4 py-2 text-xs text-foreground/50" role="status">
				Loading source pages…
			</p>{/if}
		<div class="min-h-0 flex-1 overflow-hidden">
			{#if module.data?.cohortId}
				<RagDocumentBrowser
					cohortId={module.data.cohortId}
					selectedDocumentId={recentDocumentId}
					onSelect={(doc) => chooseDocument(doc._id, doc.title)}
					onIntent={warmDocument}
				/>
			{/if}
		</div>
	</Dialog.Content>
</Dialog.Root>

{#if documentId && preview}
	{#key documentId}
		<QuestionStudioPagePicker
			{documentId}
			{pdfResource}
			initialSource={preview}
			onSourceReloaded={(result) => (preview = result)}
			bind:selectedPageNumbers={pages}
			bind:open={pagesOpen}
			purpose="citation"
			onDone={applyPages}
			onChangeDocument={changeDocument}
		/>
	{/key}
{/if}
