<script lang="ts">
	import type { Snippet } from 'svelte';
	import { sidePanel } from '#lib/components/side-panel/state.svelte.js';

	// The one layout for quizzes, tests and results. From lg up: questions on the left, the question in
	// the middle, the panel on the right, and the footer across the bottom. Below lg the column and
	// panel hide, and `header` supplies the phone top bar.
	let {
		header,
		navigator,
		tools,
		panel,
		footer,
		children
	}: {
		header?: Snippet;
		navigator?: Snippet;
		/** Notes and calculator, which open beside the panel, or in its place below xl. */
		tools?: Snippet;
		panel?: Snippet;
		footer?: Snippet;
		children: Snippet;
	} = $props();
</script>

<div class="flex h-full min-h-0 flex-col bg-background" data-study-shell>
	{@render header?.()}
	<div class="flex min-h-0 flex-1">
		{@render navigator?.()}
		<div
			class="min-w-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-20 md:px-3 md:pb-10 lg:px-6 lg:pt-3"
		>
			{@render children()}
		</div>
		{@render tools?.()}
		<div class="contents {tools && sidePanel.current ? 'max-xl:hidden' : ''}">
			{@render panel?.()}
		</div>
	</div>
	{@render footer?.()}
</div>
