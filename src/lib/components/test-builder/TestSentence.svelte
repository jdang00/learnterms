<script lang="ts">
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import SentenceNumber from './SentenceNumber.svelte';
	import SentenceWord from './SentenceWord.svelte';
	import {
		COUNT_PRESETS,
		MINUTE_PRESETS,
		PASS_PRESETS,
		QUESTION_TYPES,
		SOURCES,
		safeTagColor,
		type PoolSummary,
		type SourceFilter,
		type TestBuilderState
	} from './testBuilder.svelte.js';

	let { builder, summary }: { builder: TestBuilderState; summary: PoolSummary | undefined } =
		$props();

	const pool = $derived(builder.pool(summary));
	const modules = $derived(builder.describeModules());
	const tagColor = $derived(safeTagColor(modules.tag?.color));
	const countByType = $derived(
		new Map((summary?.byType ?? []).map((row) => [row.questionType, row.count]))
	);
	const countTone = $derived(
		builder.selectedModuleIds.length > 0 && (pool.capped || pool.eligible === 0)
			? 'warning'
			: 'primary'
	);
</script>

<p class="text-[1.625rem] leading-[1.85] font-medium tracking-tight text-pretty @2xl:text-[2rem]">
	<SentenceNumber
		aria-label="Questions"
		value={pool.effective || builder.count}
		display={String(pool.effective || builder.count)}
		min={1}
		max={Math.max(1, Math.min(builder.maxQuestions, pool.eligible || builder.maxQuestions))}
		pixelsPerStep={5}
		tone={countTone}
		onchange={(n) => builder.setCount(n)}
	>
		<DropdownMenu.RadioGroup
			value={String(builder.count)}
			onValueChange={(v) => builder.setCount(Number(v))}
		>
			{#each COUNT_PRESETS as preset (preset)}
				<DropdownMenu.RadioItem value={String(preset)} closeOnSelect>
					{preset} questions
				</DropdownMenu.RadioItem>
			{/each}
			<DropdownMenu.RadioItem value={String(builder.maxQuestions)} closeOnSelect>
				As many as match
				{#if pool.eligible > 0}
					<span class="ml-auto pl-4 font-mono text-xs text-muted-foreground">
						{Math.min(pool.eligible, builder.maxQuestions)}
					</span>
				{/if}
			</DropdownMenu.RadioItem>
		</DropdownMenu.RadioGroup>
	</SentenceNumber>
	<SentenceWord aria-label="Draw from">
		{#snippet label()}{builder.sourceWord}{/snippet}
		<DropdownMenu.RadioGroup
			value={builder.source}
			onValueChange={(v) => (builder.source = v as SourceFilter)}
		>
			{#each SOURCES as source (source.value)}
				<DropdownMenu.RadioItem value={source.value} closeOnSelect>
					{source.label}
					{#if summary?.bySource}
						<span class="ml-auto pl-4 font-mono text-xs text-muted-foreground">
							{summary.bySource[source.value]}
						</span>
					{/if}
				</DropdownMenu.RadioItem>
			{/each}
		</DropdownMenu.RadioGroup>
	</SentenceWord>
	questions from
	<SentenceWord
		aria-label="Modules"
		tone={builder.selectedModuleIds.length === 0 ? 'warning' : 'primary'}
	>
		{#snippet label()}{#if tagColor}<span
					class="mr-[0.25em] inline-block size-[0.36em] -translate-y-[0.12em] rounded-full"
					style:background={tagColor}
				></span>{/if}{modules.text}{/snippet}
		{#each builder.tagCollections as tag (tag._id)}
			{@const color = safeTagColor(tag.color)}
			<DropdownMenu.CheckboxItem
				checked={builder.isTagActive(tag._id)}
				onCheckedChange={() => builder.toggleTag(tag._id)}
			>
				<span class="size-2 shrink-0 rounded-full bg-muted-strong" style:background={color}></span>
				{tag.name}
				<span class="ml-auto pl-4 font-mono text-xs text-muted-foreground">
					{tag.moduleIds.length}
				</span>
			</DropdownMenu.CheckboxItem>
		{/each}
		{#if builder.tagCollections.length > 0}
			<DropdownMenu.Separator />
		{/if}
		<DropdownMenu.CheckboxItem
			checked={builder.allSelected}
			onCheckedChange={() => (builder.allSelected ? builder.clearModules() : builder.selectAll())}
		>
			Every module
			<span class="ml-auto pl-4 font-mono text-xs text-muted-foreground">
				{builder.modules.length}
			</span>
		</DropdownMenu.CheckboxItem>
	</SentenceWord>,
	<SentenceWord aria-label="Formats">
		{#snippet label()}{builder.typesWord}{/snippet}
		{#each QUESTION_TYPES as type (type.value)}
			<DropdownMenu.CheckboxItem
				checked={builder.types.includes(type.value)}
				disabled={builder.types.length === 1 && builder.types.includes(type.value)}
				onCheckedChange={() => builder.toggleType(type.value)}
			>
				{type.label}
				{#if builder.types.includes(type.value) && summary}
					<span class="ml-auto pl-4 font-mono text-xs text-muted-foreground">
						{countByType.get(type.value) ?? 0}
					</span>
				{/if}
			</DropdownMenu.CheckboxItem>
		{/each}
	</SentenceWord>,
	<SentenceWord aria-label="Order">
		{#snippet label()}{builder.shuffleWord}{/snippet}
		<DropdownMenu.CheckboxItem bind:checked={builder.shuffleQuestions}>
			Shuffle questions
		</DropdownMenu.CheckboxItem>
		<DropdownMenu.CheckboxItem bind:checked={builder.shuffleOptions}>
			Shuffle answer choices
		</DropdownMenu.CheckboxItem>
	</SentenceWord>,
	{#snippet timeMenu()}
		<DropdownMenu.RadioGroup
			value={builder.timed ? String(builder.minutes) : 'off'}
			onValueChange={(v) => (v === 'off' ? (builder.timed = false) : builder.setMinutes(Number(v)))}
		>
			<DropdownMenu.RadioItem value="off" closeOnSelect>No timer</DropdownMenu.RadioItem>
			{#each MINUTE_PRESETS as minutes (minutes)}
				<DropdownMenu.RadioItem value={String(minutes)} closeOnSelect>
					{minutes} minutes
				</DropdownMenu.RadioItem>
			{/each}
		</DropdownMenu.RadioGroup>
	{/snippet}
	{#if builder.timed}
		<SentenceNumber
			aria-label="Time limit"
			value={builder.minutes}
			display="{builder.minutes} min"
			min={5}
			max={240}
			step={5}
			pixelsPerStep={9}
			onchange={(n) => builder.setMinutes(n)}
		>
			{@render timeMenu()}
		</SentenceNumber>
	{:else}
		<SentenceWord aria-label="Time limit">
			{#snippet label()}no timer{/snippet}
			{@render timeMenu()}
		</SentenceWord>
	{/if}, pass at
	<SentenceNumber
		aria-label="Passing score"
		value={builder.pass}
		display="{builder.pass}%"
		min={0}
		max={100}
		step={5}
		pixelsPerStep={8}
		onchange={(n) => builder.setPass(n)}
	>
		<DropdownMenu.RadioGroup
			value={String(builder.pass)}
			onValueChange={(v) => builder.setPass(Number(v))}
		>
			{#each PASS_PRESETS as pct (pct)}
				<DropdownMenu.RadioItem value={String(pct)} closeOnSelect>{pct}%</DropdownMenu.RadioItem>
			{/each}
		</DropdownMenu.RadioGroup>
	</SentenceNumber>.
</p>
