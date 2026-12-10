<script lang="ts">
	import ArrowDown from '@lucide/svelte/icons/arrow-down';
	import ArrowUp from '@lucide/svelte/icons/arrow-up';
	import X from '@lucide/svelte/icons/x';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { SegmentedControl } from '#lib/components/ui/segmented-control/index.js';
	import { Switch } from '#lib/components/ui/switch/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { responseText } from '#lib/utils/freeResponse.js';
	import { PAPER, type PrintSettings } from './settings.js';
	import { MAX_VERSIONS } from './versions.js';
	import type { PrintStudioState } from './printStudio.svelte.js';

	let { studio }: { studio: PrintStudioState } = $props();

	const s = $derived(studio.settings);

	type Toggle = 'nameLine' | 'idLine' | 'images' | 'findings' | 'rationales' | 'answerSheet';

	const toggles = $derived(
		(
			[
				['images', 'Images', true],
				['findings', 'Exam findings', true],
				['rationales', 'Rationales', studio.mode !== 'test'],
				['answerSheet', 'Answer sheet', studio.mode === 'test']
			] as Array<[Toggle, string, boolean]>
		).filter(([, , shown]) => shown)
	);

	function number(value: string, fallback: number) {
		const parsed = Number(value);
		return Number.isFinite(parsed) ? parsed : fallback;
	}
</script>

{#snippet toggle(key: Toggle, label: string)}
	<div class="flex items-center justify-between gap-3">
		<Label for="print-{key}" class="font-normal">{label}</Label>
		<Switch
			id="print-{key}"
			checked={s[key]}
			onCheckedChange={(checked) => studio.setSetting(key, checked)}
		/>
	</div>
{/snippet}

{#snippet segmented(
	key: string,
	label: string,
	value: string,
	options: Array<{ value: string; label: string }>,
	onChange: (value: string) => void
)}
	<div class="flex items-center justify-between gap-3">
		<span class="text-sm" id="print-{key}-label">{label}</span>
		<SegmentedControl
			size="xs"
			activeVariant="raised"
			track="muted"
			aria-labelledby="print-{key}-label"
			{value}
			{options}
			onValueChange={onChange}
		/>
	</div>
{/snippet}

<div class="space-y-7">
	<section class="space-y-3">
		<h2 class="label-caps text-muted-foreground">Header</h2>
		<div class="space-y-1.5">
			<Label for="print-subtitle">Course</Label>
			<Input
				id="print-subtitle"
				value={s.subtitle}
				oninput={(e) => studio.setSetting('subtitle', e.currentTarget.value)}
			/>
		</div>
		<div class="space-y-1.5">
			<Label for="print-date">Date</Label>
			<Input
				id="print-date"
				value={s.dateLine}
				oninput={(e) => studio.setSetting('dateLine', e.currentTarget.value)}
			/>
		</div>
		<div class="space-y-1.5">
			<Label for="print-instructions">Instructions</Label>
			<Textarea
				id="print-instructions"
				rows={3}
				value={s.instructions}
				oninput={(e) => studio.setSetting('instructions', e.currentTarget.value)}
			/>
		</div>
		{#if studio.mode === 'test'}
			{@render toggle('nameLine', 'Name line')}
			{@render toggle('idLine', 'ID line')}
		{/if}
	</section>

	<section class="space-y-3">
		<h2 class="label-caps text-muted-foreground">Layout</h2>
		{@render segmented(
			'paper',
			'Paper',
			s.paper,
			Object.entries(PAPER).map(([value, paper]) => ({ value, label: paper.label })),
			(value) => studio.setSetting('paper', value === 'a4' ? 'a4' : 'letter')
		)}
		{@render segmented(
			'columns',
			'Columns',
			String(s.columns),
			[
				{ value: '1', label: '1' },
				{ value: '2', label: '2' }
			],
			(value) => studio.setSetting('columns', value === '2' ? 2 : 1)
		)}
		{@render segmented(
			'textSize',
			'Text',
			s.textSize,
			[
				{ value: 'small', label: 'S' },
				{ value: 'medium', label: 'M' },
				{ value: 'large', label: 'L' }
			],
			(value) => studio.setSetting('textSize', value as PrintSettings['textSize'])
		)}
	</section>

	{#if studio.mode !== 'study'}
		<section class="space-y-3">
			<h2 class="label-caps text-muted-foreground">Versions</h2>
			{@render segmented(
				'versions',
				'Versions',
				String(studio.versionCount),
				Array.from({ length: MAX_VERSIONS }, (_, i) => ({
					value: String(i + 1),
					label: String(i + 1)
				})),
				(value) => studio.setSetting('versions', Number(value))
			)}
			{#if studio.versionCount > 1}
				<div class="flex items-center justify-between gap-3">
					<Label for="print-shuffleChoices" class="font-normal">Shuffle choices</Label>
					<Switch
						id="print-shuffleChoices"
						checked={s.shuffleChoices ?? true}
						onCheckedChange={(checked) => studio.setSetting('shuffleChoices', checked)}
					/>
				</div>
			{/if}
		</section>
	{/if}

	<section class="space-y-3">
		<h2 class="label-caps text-muted-foreground">Content</h2>
		{#if studio.mode !== 'study'}
			<div class="flex items-center justify-between gap-3">
				<Label for="print-points" class="font-normal">Points each</Label>
				<Input
					id="print-points"
					type="number"
					min={0}
					max={100}
					step={0.5}
					class="h-8 w-20 text-right tabular-nums"
					value={s.points}
					oninput={(e) => studio.setSetting('points', number(e.currentTarget.value, 0))}
				/>
			</div>
		{/if}
		{#each toggles as [key, label] (key)}
			{@render toggle(key, label)}
		{/each}
		{#if studio.mode === 'test'}
			<div class="flex items-center justify-between gap-3">
				<Label for="print-lines" class="font-normal">Writing lines</Label>
				<Input
					id="print-lines"
					type="number"
					min={0}
					max={30}
					class="h-8 w-20 text-right tabular-nums"
					value={s.responseLines}
					oninput={(e) => studio.setSetting('responseLines', number(e.currentTarget.value, 6))}
				/>
			</div>
		{/if}
	</section>

	<section class="space-y-2">
		<h2 class="label-caps text-muted-foreground">
			Questions <span class="tabular-nums">{studio.baseItems.length}</span>
		</h2>
		<ol class="space-y-0.5">
			{#each studio.baseItems as item, index (item.id)}
				<li class="group flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-muted">
					<span class="w-6 shrink-0 text-right text-xs tabular-nums text-muted-foreground"
						>{item.number}</span
					>
					<span class="min-w-0 flex-1 truncate text-sm">{responseText(item.stem)}</span>
					<div
						class="flex opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100"
					>
						<Button
							variant="ghost"
							tone="neutral"
							size="xs"
							shape="circle"
							tooltip="Move up"
							disabled={index === 0}
							onclick={() => studio.moveQuestion(item.id, -1)}><ArrowUp /></Button
						>
						<Button
							variant="ghost"
							tone="neutral"
							size="xs"
							shape="circle"
							tooltip="Move down"
							disabled={index === studio.baseItems.length - 1}
							onclick={() => studio.moveQuestion(item.id, 1)}><ArrowDown /></Button
						>
						<Button
							variant="ghost"
							tone="neutral"
							size="xs"
							shape="circle"
							tooltip="Remove"
							disabled={studio.baseItems.length === 1}
							onclick={() => studio.removeQuestion(item.id)}><X /></Button
						>
					</div>
				</li>
			{/each}
		</ol>
	</section>
</div>
