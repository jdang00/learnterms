<script lang="ts">
	import { cn } from '#lib/utils.js';
	import { STATUS_FILL, STATUS_LABEL, type NavigatorStatus } from './navigator.js';

	let {
		number,
		status = 'unanswered',
		flagged = false,
		current = false,
		label,
		class: className,
		onclick
	}: {
		number: number;
		status?: NavigatorStatus;
		flagged?: boolean;
		current?: boolean;
		label?: string;
		class?: string;
		onclick: () => void;
	} = $props();
</script>

<button
	type="button"
	data-question-cell
	data-status={status}
	data-current={current || undefined}
	class={cn(
		'relative grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-[0.9375rem] font-semibold tabular-nums outline-none transition-[scale,background-color] focus-visible:ring-3 focus-visible:ring-ring/40 active:scale-95',
		STATUS_FILL[status],
		current && 'ring-2 ring-primary ring-offset-2 ring-offset-background',
		className
	)}
	aria-current={current ? 'step' : undefined}
	aria-label={label ??
		`Question ${number}, ${STATUS_LABEL[status].toLowerCase()}${flagged ? ', flagged' : ''}`}
	{onclick}
>
	{number}
	{#if flagged}
		<span
			data-question-flag
			class="absolute top-0 right-0 size-3 rounded-full bg-warning ring-2 ring-background"
			aria-hidden="true"
		></span>
	{/if}
</button>
