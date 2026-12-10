<script lang="ts" module>
	import type { ShowcaseMeta } from '../showcases';

	export const meta: ShowcaseMeta = {
		title: 'Print and PDF',
		summary:
			'Paginated test, answer key and study guide sheets built from saved print documents; the browser saves them as PDF.',
		updated: '2026-12-09',
		sources: [
			'src/lib/print/PrintPages.svelte',
			'src/lib/print/PrintBlockView.svelte',
			'src/lib/print/PrintStudio.svelte',
			'src/lib/print/paginate.ts',
			'src/lib/print/print.css',
			'src/convex/print/documents.ts'
		]
	};
</script>

<script lang="ts">
	import { SegmentedControl } from '#lib/components/ui/segmented-control/index.js';
	import PrintPages from '#lib/print/PrintPages.svelte';
	import { PRINT_MODES, type PrintMode, type PrintSettings } from '#lib/print/settings.js';
	import { versionItems } from '#lib/print/versions.js';
	import ShowcaseSection from '../ShowcaseSection.svelte';
	import { printItems, printSettings } from './printFixtures';

	let columns = $state<PrintSettings['columns']>(1);
	let width = $state(0);
	const settings = $derived({ ...printSettings, columns, answerSheet: true });
	const scale = $derived(Math.min(0.75, (width - 32) / 816));
	const versionB = versionItems(printItems, 1, 'showcase', true);
</script>

<div class="mb-6" bind:clientWidth={width}>
	<SegmentedControl
		aria-label="Columns"
		activeVariant="raised"
		track="muted"
		bind:value={() => String(columns), (value) => (columns = value === '2' ? 2 : 1)}
		options={[
			{ value: '1', label: '1 column' },
			{ value: '2', label: '2 columns' }
		]}
	/>
</div>

{#each Object.entries(PRINT_MODES) as [mode, label] (mode)}
	<ShowcaseSection title={label}>
		<div class="surface-muted flex justify-center py-6">
			{#if width}
				<PrintPages
					items={printItems}
					{settings}
					mode={mode as PrintMode}
					title="Ocular Disease Midterm"
					{scale}
				/>
			{/if}
		</div>
	</ShowcaseSection>
{/each}

<ShowcaseSection title="Version B">
	<div class="surface-muted flex justify-center py-6">
		{#if width}
			<PrintPages
				items={versionB}
				{settings}
				mode="test"
				title="Ocular Disease Midterm"
				version="B"
				{scale}
			/>
		{/if}
	</div>
</ShowcaseSection>
