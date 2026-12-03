<script lang="ts">
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import * as InputGroup from '#lib/components/ui/input-group/index.js';
	import type { TrackableItem } from './runtime.js';

	let {
		item,
		raw,
		exempt,
		canExempt,
		exemptDisabled,
		suffix,
		onExempt,
		onInput,
		onkeydown
	}: {
		item: TrackableItem;
		raw: string;
		exempt: boolean;
		canExempt: boolean;
		exemptDisabled: boolean;
		suffix: string;
		onExempt: () => void;
		onInput: (value: string) => void;
		onkeydown: (event: KeyboardEvent) => void;
	} = $props();
</script>

<li class="flex items-center gap-3 px-4 py-2.5">
	<div class="min-w-0 flex-1">
		<label for="gc-{item.key}" class="block text-sm font-medium text-foreground">
			{item.label}
		</label>
	</div>
	{#if canExempt}
		<div class="flex items-center gap-1.5 text-xs text-foreground/70">
			<Checkbox
				id="gc-exempt-{item.key}"
				class="size-3.5"
				aria-label="Exempt {item.label}"
				checked={exempt}
				disabled={exemptDisabled}
				onCheckedChange={onExempt}
			/>
			<label for="gc-exempt-{item.key}">Exempt</label>
		</div>
	{/if}
	<InputGroup.Root
		class="h-8 w-24 sm:w-28 {raw.trim() ? 'border-primary' : ''} {exempt ? 'opacity-60' : ''}"
	>
		<InputGroup.Input
			id="gc-{item.key}"
			type="text"
			inputmode="decimal"
			class="text-right font-mono"
			data-gc-input
			readonly={exempt}
			value={raw}
			{onkeydown}
			oninput={(event) => onInput((event.currentTarget as HTMLInputElement).value)}
		/>
		<InputGroup.Addon align="inline-end" class="text-xs text-foreground/60 font-mono">
			{suffix}
		</InputGroup.Addon>
	</InputGroup.Root>
</li>
