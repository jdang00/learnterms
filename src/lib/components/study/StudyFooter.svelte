<script lang="ts" module>
	export type FooterStep = {
		run: () => void;
		disabled?: boolean;
		/** Spoken name and tooltip, when it says more than Previous or Next. */
		label?: string;
	};
</script>

<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import type { Snippet } from 'svelte';
	import { Button } from '#lib/components/ui/button/index.js';

	// The bar under every study screen: tools on the left, Previous and Next always in the right corner.
	let {
		label,
		previous,
		next,
		arrowKeys = true,
		above,
		children
	}: {
		label: string;
		previous: FooterStep;
		next: FooterStep;
		/** Whether this screen handles ← and →, so the tooltips can say so. */
		arrowKeys?: boolean;
		/** Pinned just above the bar without taking clicks; interactive content sets pointer-events-auto. */
		above?: Snippet;
		children: Snippet;
	} = $props();

	const STEP = 'h-11 w-11 px-0 lg:w-34';
</script>

<div
	class="relative z-40 mb-(--keyboard-inset) flex shrink-0 items-center gap-1 border-t border-border bg-background px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] md:gap-3 md:px-4 md:pt-3 md:pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]"
	data-study-footer
	role="toolbar"
	aria-label={label}
>
	{#if above}<div class="pointer-events-none absolute inset-x-0 bottom-full">
			{@render above()}
		</div>{/if}
	{@render children()}
	<div class="ms-auto flex shrink-0">
		<Button
			variant="outline"
			tone="neutral"
			shape="segment-start"
			class={STEP}
			data-step="previous"
			disabled={previous.disabled}
			aria-label={previous.label ?? 'Previous question'}
			tooltip={previous.label ?? 'Previous question'}
			tooltipKbd={arrowKeys ? '←' : undefined}
			onclick={previous.run}
		>
			<ArrowLeft size={18} /><span class="hidden lg:inline">Previous</span>
		</Button>
		<Button
			variant="solid"
			tone="neutral"
			shape="segment-end"
			class={STEP}
			data-step="next"
			disabled={next.disabled}
			aria-label={next.label ?? 'Next question'}
			tooltip={next.label ?? 'Next question'}
			tooltipKbd={arrowKeys ? '→' : undefined}
			onclick={next.run}
		>
			<span class="hidden lg:inline">Next</span><ArrowRight size={18} />
		</Button>
	</div>
</div>
