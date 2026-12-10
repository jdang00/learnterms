<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Printer from '@lucide/svelte/icons/printer';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import { resolve } from '$app/paths';
	import * as Alert from '#lib/components/ui/alert/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { LoadingState } from '#lib/components/ui/spinner/index.js';
	import { SegmentedControl } from '#lib/components/ui/segmented-control/index.js';
	import PrintPages from './PrintPages.svelte';
	import PrintSettingsPanel from './PrintSettingsPanel.svelte';
	import { PAPER, PRINT_MODES, type PrintMode } from './settings.js';
	import type { PrintStudioState } from './printStudio.svelte.js';
	import { versionLabel } from './versions.js';

	let { studio }: { studio: PrintStudioState } = $props();

	const data = $derived(studio.data);
	let previewWidth = $state(0);
	const paperWidth = $derived(PAPER[studio.settings.paper].width);
	const scale = $derived(previewWidth ? Math.min(1, (previewWidth - 32) / paperWidth) : 0);

	const modeOptions = Object.entries(PRINT_MODES).map(([value, label]) => ({ value, label }));

	function onkeydown(event: KeyboardEvent) {
		if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'p') {
			event.preventDefault();
			void studio.print();
		}
	}

	// Save pending edits when leaving the studio.
	$effect(() => () => void studio.flush());

	function formatDate(timestamp: number) {
		return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
	}
</script>

<svelte:window {onkeydown} onbeforeunload={() => void studio.flush()} />

<div class="mx-auto flex min-h-screen max-w-[1600px] flex-col gap-4 p-4 lg:p-6">
	<header class="flex flex-wrap items-center gap-3">
		{#if data}
			<Button
				href={resolve('/admin/[classId]/print', { classId: data.classId })}
				variant="ghost"
				tone="neutral"
				size="sm"
				shape="circle"
				tooltip="All print documents"
				><ArrowLeft />
			</Button>
		{/if}
		<input
			aria-label="Title"
			class="title-page min-w-0 flex-1 rounded-lg bg-transparent px-1 outline-none focus-visible:ring-2 focus-visible:ring-ring"
			value={studio.title}
			oninput={(e) => studio.setTitle(e.currentTarget.value)}
		/>
		<SegmentedControl
			aria-label="Print as"
			activeVariant="raised"
			track="muted"
			value={studio.mode}
			options={modeOptions}
			onValueChange={(value) => (studio.mode = value as PrintMode)}
		/>
		{#if studio.versionCount > 1 && studio.mode !== 'study'}
			<SegmentedControl
				aria-label="Version"
				activeVariant="raised"
				track="muted"
				value={String(studio.activeVersion)}
				options={Array.from({ length: studio.versionCount }, (_, i) => ({
					value: String(i),
					label: versionLabel(i)
				}))}
				onValueChange={(value) => (studio.version = Number(value))}
			/>
		{/if}
		<Button
			onclick={() => void studio.print()}
			disabled={!studio.pageCount}
			tooltip="Print or save as PDF"
			tooltipKbd={['⌘', 'P']}
		>
			<Printer />Print
		</Button>
	</header>

	{#if studio.saveError}
		<Alert.Root tone="error">
			<TriangleAlert />
			<Alert.Title>Changes aren't saved: {studio.saveError}</Alert.Title>
		</Alert.Root>
	{/if}
	{#if data && (data.editedSincePrint > 0 || data.missing > 0)}
		<Alert.Root tone="warning">
			<TriangleAlert />
			<Alert.Title>
				{#if data.editedSincePrint > 0 && data.printedAt}
					{data.editedSincePrint} question{data.editedSincePrint === 1 ? ' was' : 's were'} edited since
					this was printed on {formatDate(data.printedAt)}.
				{/if}
				{#if data.missing > 0}
					{data.missing} deleted question{data.missing === 1 ? ' is' : 's are'} left out.
				{/if}
			</Alert.Title>
		</Alert.Root>
	{/if}

	<div class="grid flex-1 gap-6 lg:grid-cols-[18.5rem_minmax(0,1fr)]">
		<aside
			class="surface p-4 lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:self-start lg:overflow-y-auto"
		>
			<PrintSettingsPanel {studio} />
		</aside>

		<div class="min-w-0">
			<div
				class="mb-3 flex items-center justify-between text-sm text-muted-foreground tabular-nums"
			>
				<span>
					{studio.pageCount
						? `${studio.pageCount} page${studio.pageCount === 1 ? '' : 's'}`
						: 'Laying out…'}
				</span>
				<span>{studio.saving ? 'Saving…' : ''}</span>
			</div>
			<div
				class="surface-muted flex min-h-[60vh] justify-center overflow-hidden px-4 py-6"
				bind:clientWidth={previewWidth}
			>
				{#if scale > 0 && studio.items.length}
					<PrintPages
						items={studio.items}
						settings={studio.settings}
						mode={studio.mode}
						title={studio.title}
						version={studio.versionName}
						{scale}
						bind:pageCount={studio.pageCount}
					/>
				{:else if !studio.items.length}
					<p class="self-center text-sm text-muted-foreground">No questions.</p>
				{:else}
					<LoadingState label="Laying out pages…" />
				{/if}
			</div>
		</div>
	</div>
</div>
