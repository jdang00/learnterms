<script lang="ts">
	import '@fontsource-variable/inter';
	import './print.css';
	import PrintBlockView from './PrintBlockView.svelte';
	import PrintTitleBlock from './PrintTitleBlock.svelte';
	import { answerSheetBlocks, mainBlocks, type PrintBlock } from './layout.js';
	import { paginate } from './paginate.js';
	import type { PrintItem } from './questions.js';
	import {
		COLUMN_GAP,
		FOOTER,
		PAGE_MARGIN,
		PAPER,
		TEXT_SIZE,
		contentBox,
		type PrintMode,
		type PrintSettings
	} from './settings.js';

	let {
		items,
		settings,
		mode,
		title,
		version = null,
		scale = 1,
		pageCount = $bindable(0)
	}: {
		items: PrintItem[];
		settings: PrintSettings;
		mode: PrintMode;
		title: string;
		/** "B" when the document prints several versions. */
		version?: string | null;
		scale?: number;
		pageCount?: number;
	} = $props();

	const SHEET_GAP = 28;

	const paper = $derived(PAPER[settings.paper]);
	const box = $derived(contentBox(settings));
	const sheetBox = $derived(contentBox({ paper: settings.paper, columns: 2 }));
	const flow = $derived(mainBlocks(items, mode, settings));
	const sheetFlow = $derived(
		mode === 'test' && settings.answerSheet ? answerSheetBlocks(items) : []
	);
	const byId = $derived(new Map([...flow, ...sheetFlow].map((block) => [block.id, block])));

	let heights = $state<Record<string, number>>({});

	function measure(node: HTMLElement, key: string) {
		let current = key;
		const observer = new ResizeObserver(([entry]) => {
			heights[current] = Math.ceil(entry.borderBoxSize[0]?.blockSize ?? node.offsetHeight);
		});
		observer.observe(node);
		return {
			update(next: string) {
				current = next;
				heights[current] = Math.ceil(node.offsetHeight);
			},
			destroy: () => observer.disconnect()
		};
	}

	const measured = (blocks: PrintBlock[]) => blocks.every((block) => heights[block.id] > 0);
	const ready = $derived(
		heights.title > 0 &&
			measured(flow) &&
			(sheetFlow.length === 0 || (heights.sheetTitle > 0 && measured(sheetFlow)))
	);

	const toFlow = (blocks: PrintBlock[]) =>
		blocks.map((block) => ({
			id: block.id,
			height: heights[block.id],
			keepWithNext: block.type === 'question' && block.keepWithNext
		}));

	const pages = $derived.by(() => {
		if (!ready) return [];
		const main = paginate(toFlow(flow), {
			columns: settings.columns,
			height: box.height,
			firstPageReserve: heights.title
		}).map((page, index) => ({ ...page, columnWidth: box.columnWidth, title: index === 0 }));
		const sheet = sheetFlow.length
			? paginate(toFlow(sheetFlow), {
					columns: 2,
					height: sheetBox.height,
					firstPageReserve: heights.sheetTitle
				}).map((page, index) => ({
					...page,
					columnWidth: sheetBox.columnWidth,
					sheetTitle: index === 0
				}))
			: [];
		return [...main, ...sheet] as Array<
			(typeof main)[number] & { sheetTitle?: boolean; title?: boolean }
		>;
	});

	$effect(() => {
		pageCount = pages.length;
	});

	const totalHeight = $derived(
		pages.length * paper.height + Math.max(0, pages.length - 1) * SHEET_GAP
	);
</script>

<div class="paper" data-theme="light" style:--paper-text={TEXT_SIZE[settings.textSize]}>
	<!-- Off-screen copies at column width; their heights drive pagination. -->
	<div
		aria-hidden="true"
		style="position: absolute; left: -100000px; top: 0; visibility: hidden; pointer-events: none"
	>
		<div style:width="{box.width}px" use:measure={'title'}>
			<PrintTitleBlock {title} {settings} {mode} questionCount={items.length} {version} />
		</div>
		{#if sheetFlow.length}
			<div style:width="{sheetBox.width}px" use:measure={'sheetTitle'}>
				<PrintTitleBlock {title} {settings} {mode} questionCount={items.length} {version} sheet />
			</div>
		{/if}
		{#each flow as block (block.id)}
			<div style:width="{box.columnWidth}px" use:measure={block.id}>
				<PrintBlockView {block} {items} {mode} {settings} />
			</div>
		{/each}
		{#each sheetFlow as block (block.id)}
			<div style:width="{sheetBox.columnWidth}px" use:measure={block.id}>
				<PrintBlockView {block} {items} {mode} {settings} />
			</div>
		{/each}
	</div>

	<div
		style:width="{paper.width * scale}px"
		style:height="{totalHeight * scale}px"
		style:position="relative"
	>
		<div
			data-print-output
			style:width="{paper.width}px"
			style:transform="scale({scale})"
			style="transform-origin: top left; display: flex; flex-direction: column; gap: {SHEET_GAP}px"
		>
			{#each pages as page, index (index)}
				<section
					class="paper-sheet"
					data-paper={settings.paper}
					aria-label="Page {index + 1}"
					style:width="{paper.width}px"
					style:height="{paper.height}px"
					style:padding="{PAGE_MARGIN.top}px {PAGE_MARGIN.x}px {PAGE_MARGIN.bottom + FOOTER}px"
				>
					{#if page.title}
						<PrintTitleBlock {title} {settings} {mode} questionCount={items.length} {version} />
					{:else if page.sheetTitle}
						<PrintTitleBlock
							{title}
							{settings}
							{mode}
							questionCount={items.length}
							{version}
							sheet
						/>
					{/if}
					<div
						class="paper-columns"
						style:grid-template-columns="repeat({page.columns.length}, {page.columnWidth}px)"
						style:column-gap="{COLUMN_GAP}px"
					>
						{#each page.columns as ids, column (column)}
							<div>
								{#each ids as id (id)}
									{@const block = byId.get(id)}
									{#if block}<PrintBlockView {block} {items} {mode} {settings} />{/if}
								{/each}
							</div>
						{/each}
					</div>
					<footer
						class="paper-footer"
						style:left="{PAGE_MARGIN.x}px"
						style:right="{PAGE_MARGIN.x}px"
						style:bottom="{PAGE_MARGIN.bottom - 8}px"
					>
						<span>
							{title}{#if version}&nbsp;&nbsp;·&nbsp;&nbsp;Version {version}{/if}{#if mode === 'key'}<span
									class="paper-key-label">&nbsp;&nbsp;Answer key</span
								>{:else if mode === 'study'}&nbsp;&nbsp;·&nbsp;&nbsp;Study guide{/if}
						</span>
						<span>{index + 1} / {pages.length}</span>
					</footer>
				</section>
			{/each}
		</div>
	</div>
</div>
