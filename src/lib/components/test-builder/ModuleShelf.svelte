<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import Flag from '@lucide/svelte/icons/flag';
	import { Button } from '#lib/components/ui/button/index.js';
	import { safeTagColor, type TestBuilderState } from './testBuilder.svelte.js';

	let { builder }: { builder: TestBuilderState } = $props();

	function progressPct(interacted: number, total: number) {
		return total > 0 ? Math.min(100, Math.round((interacted / total) * 100)) : 0;
	}
</script>

<section class="flex flex-col gap-3" aria-labelledby="test-builder-modules">
	<div class="flex flex-wrap items-center gap-1.5">
		<h2 id="test-builder-modules" class="mr-2 text-base font-semibold">Modules</h2>
		{#each builder.tagCollections as tag (tag._id)}
			{@const active = builder.isTagActive(tag._id)}
			{@const color = safeTagColor(tag.color)}
			<Button
				size="sm"
				variant={active ? 'soft' : 'outline'}
				tone={active ? 'primary' : 'neutral'}
				aria-pressed={active}
				onclick={() => builder.toggleTag(tag._id)}
			>
				<span class="size-2 rounded-full bg-muted-strong" style:background={color}></span>
				{tag.name}
			</Button>
		{/each}
		<span class="flex-1"></span>
		<Button
			size="sm"
			variant="ghost"
			tone="neutral"
			onclick={() => builder.selectAll()}
			disabled={builder.allSelected}
		>
			All
		</Button>
		<Button
			size="sm"
			variant="ghost"
			tone="neutral"
			onclick={() => builder.clearModules()}
			disabled={builder.selectedModuleIds.length === 0}
		>
			None
		</Button>
	</div>

	<div class="grid grid-cols-1 gap-2 @3xl:grid-cols-2 @5xl:grid-cols-3">
		{#each builder.modules as module (module._id)}
			{@const done = progressPct(module.progress?.interacted ?? 0, module.questionCount)}
			<button
				type="button"
				aria-pressed={builder.isSelected(module._id)}
				class="group relative flex min-h-12 items-center gap-3 overflow-hidden rounded-xl border border-border px-3 py-2 text-left transition-colors hover:border-primary/40 aria-pressed:border-primary/45 aria-pressed:bg-primary/8 focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none"
				onclick={() => builder.toggleModule(module._id)}
			>
				<span
					class="grid size-4.5 shrink-0 place-items-center rounded-[5px] border-[1.5px] border-input text-transparent transition-colors group-aria-pressed:border-primary group-aria-pressed:bg-primary group-aria-pressed:text-primary-foreground"
				>
					<Check class="size-3" strokeWidth={3} />
				</span>
				<span class="text-lg leading-none">{module.emoji || '📘'}</span>
				<span class="min-w-0 flex-1 truncate font-medium">{module.title}</span>
				{#if module.tags.length > 0}
					<span class="flex shrink-0 gap-0.5" aria-hidden="true">
						{#each module.tags as tag (tag._id)}
							<span
								class="size-1.5 rounded-full bg-muted-strong"
								style:background={safeTagColor(tag.color)}
							></span>
						{/each}
					</span>
				{/if}
				{#if module.progress?.flagged}
					<span class="flex shrink-0 items-center gap-0.5 font-mono text-xs text-warning-ink">
						<Flag class="size-3" />{module.progress.flagged}
						<span class="sr-only">flagged</span>
					</span>
				{/if}
				<span class="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
					{module.questionCount}<span class="sr-only"> questions</span>
				</span>
				{#if done > 0}
					<span
						class="absolute inset-x-0 bottom-0 h-0.5 bg-mastered/15"
						role="progressbar"
						aria-label="Done"
						aria-valuenow={done}
						aria-valuemin={0}
						aria-valuemax={100}
					>
						<span class="block h-full bg-mastered/70" style:width="{done}%"></span>
					</span>
				{/if}
			</button>
		{/each}
	</div>
</section>
