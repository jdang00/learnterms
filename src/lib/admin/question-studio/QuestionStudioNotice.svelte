<script lang="ts">
	import AlertTriangle from '@lucide/svelte/icons/alert-triangle';
	import * as Alert from '#lib/components/ui/alert/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { fade } from 'svelte/transition';
	let {
		message,
		conflicts = [],
		disabled = false,
		onSelect,
		onRemove,
		onDismiss
	}: {
		message: string;
		conflicts?: number[];
		disabled?: boolean;
		onSelect?: (index: number) => void;
		onRemove?: () => void;
		onDismiss: () => void;
	} = $props();
</script>

{#if message || conflicts.length}
	<div
		class="shrink-0"
		in:fade={{ duration: 150 }}
		{@attach (el) => {
			if (el.closest('.qs-shell')) el.scrollIntoView({ block: 'nearest' });
		}}
	>
		<Alert.Root tone="error">
			<AlertTriangle size={16} />
			<Alert.Title class="pr-2">{message || 'Overlap found. Nothing saved.'}</Alert.Title>
			{#if conflicts.length && !message && onSelect && onRemove}
				<Alert.Description>
					<div class="mt-1 flex max-h-20 flex-wrap items-center gap-1 overflow-y-auto">
						{#each conflicts as i (i)}
							<Button
								size="xs"
								variant="outline"
								tone="neutral"
								{disabled}
								onclick={() => onSelect?.(i)}
								aria-label={'Inspect question ' + (i + 1)}>Q{i + 1}</Button
							>
						{/each}
					</div>
					<Button class="mt-1" size="xs" variant="soft" tone="neutral" {disabled} onclick={onRemove}
						>Deselect {conflicts.length} {conflicts.length === 1 ? 'overlap' : 'overlaps'}</Button
					>
				</Alert.Description>
			{/if}
			<Alert.Action>
				<Button variant="ghost" tone="neutral" size="xs" onclick={onDismiss}>Dismiss</Button>
			</Alert.Action>
		</Alert.Root>
	</div>
{/if}
