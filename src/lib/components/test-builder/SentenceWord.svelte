<script lang="ts">
	import type { Snippet } from 'svelte';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import { tokenClass, type TokenTone } from './sentenceToken.js';

	let {
		label,
		children,
		tone = 'primary',
		'aria-label': ariaLabel
	}: {
		label: Snippet;
		children: Snippet;
		tone?: TokenTone;
		'aria-label': string;
	} = $props();
</script>

<DropdownMenu.Root
	><DropdownMenu.Trigger class={tokenClass(tone)} aria-label={ariaLabel}>
		{@render label()}
	</DropdownMenu.Trigger><DropdownMenu.Content class="w-auto min-w-56" align="start">
		{@render children()}
	</DropdownMenu.Content>
</DropdownMenu.Root>
