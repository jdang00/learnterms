<script lang="ts">
	import type { Snippet } from 'svelte';
	import { fly } from 'svelte/transition';
	import { prefersReducedMotion } from 'svelte/motion';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import { tokenClass, type TokenTone } from './sentenceToken.js';

	let {
		value,
		display,
		min,
		max,
		step = 1,
		pixelsPerStep = 6,
		onchange,
		tone = 'primary',
		children,
		'aria-label': ariaLabel
	}: {
		value: number;
		display: string;
		min: number;
		max: number;
		step?: number;
		/** Horizontal drag distance for one step. */
		pixelsPerStep?: number;
		onchange: (value: number) => void;
		tone?: TokenTone;
		/** Menu of quick picks, opened by a tap. */
		children: Snippet;
		'aria-label': string;
	} = $props();

	let open = $state(false);
	let scrubbing = $state(false);
	let direction = $state(1);
	let drag: { x: number; start: number } | null = null;

	const clamp = (n: number) => Math.max(min, Math.min(max, n));

	function set(next: number) {
		const clamped = clamp(next);
		if (clamped === value) return;
		direction = clamped > value ? 1 : -1;
		onchange(clamped);
	}

	function onpointerdown(event: PointerEvent) {
		if (event.button !== 0) return;
		drag = { x: event.clientX, start: value };
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
	}

	function onpointermove(event: PointerEvent) {
		if (!drag) return;
		const dx = event.clientX - drag.x;
		if (!scrubbing && Math.abs(dx) < 4) return;
		scrubbing = true;
		set(drag.start + Math.round(dx / pixelsPerStep) * step);
	}

	function onpointerup() {
		if (!drag) return;
		const tapped = !scrubbing;
		drag = null;
		scrubbing = false;
		if (tapped) open = !open;
	}

	function onpointercancel() {
		drag = null;
		scrubbing = false;
	}

	function onkeydown(event: KeyboardEvent) {
		const delta = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[event.key];
		if (delta === undefined) return;
		event.preventDefault();
		set(value + delta * step * (event.shiftKey ? 5 : 1));
	}

	// Enter and Space arrive as clicks with no pointer detail.
	function onclick(event: MouseEvent) {
		if (event.detail === 0) open = !open;
	}
</script>

<DropdownMenu.Root bind:open
	><DropdownMenu.Trigger>
		{#snippet child({ props })}
			<button
				{...props}
				type="button"
				class={tokenClass(tone, true)}
				aria-label="{ariaLabel}: {display}"
				data-scrubbing={scrubbing || undefined}
				{onpointerdown}
				{onpointermove}
				{onpointerup}
				{onpointercancel}
				{onkeydown}
				{onclick}
			>
				{#key display}
					<span
						class="inline-block"
						in:fly={{ y: direction * -8, duration: prefersReducedMotion.current ? 0 : 140 }}
						>{display}</span
					>
				{/key}
			</button>
		{/snippet}
	</DropdownMenu.Trigger><DropdownMenu.Content class="w-auto min-w-44" align="start">
		{@render children()}
	</DropdownMenu.Content>
</DropdownMenu.Root>
