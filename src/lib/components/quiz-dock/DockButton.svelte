<script lang="ts">
	import { mergeProps } from 'bits-ui';
	import { Tip } from '#lib/components/ui/tooltip/index.js';
	import { cn } from '#lib/utils.js';
	import { dockButtonClass, isPassive, lookFor, READOUT_CLASS } from './dockStyles';
	import type { DockDisplay } from './layouts';
	import ReadoutContent from './ReadoutContent.svelte';
	import { ariaShortcutFor, shortcutLabelFor } from './shortcuts';
	import type { CommandSource, QuizCommand } from './types';

	let {
		command,
		source,
		display = 'icon',
		class: className = ''
	}: {
		command: QuizCommand;
		source: CommandSource;
		display?: DockDisplay;
		class?: string;
	} = $props();

	const label = $derived(command.label());
	const active = $derived(command.active?.() ?? false);
	const Icon = $derived(active && command.activeIcon ? command.activeIcon : command.icon);
	const attributes = $derived({
		'data-slot': 'button',
		'data-command': command.id,
		'data-variant': lookFor(command, active).variant,
		class: cn(dockButtonClass(command, display, active), className),
		'aria-label': label
	});
</script>

{#snippet content()}
	{#if display !== 'label'}<Icon size={19} />{/if}
	{#if display !== 'icon'}{label}{/if}
{/snippet}

{#if isPassive(command)}
	<span
		class={READOUT_CLASS}
		role="status"
		aria-label="{command.name}: {label}"
		title={command.description}
	>
		<ReadoutContent {command} />
	</span>
{:else}
	<Tip label={command.detail?.() ?? label} kbd={shortcutLabelFor(command.id)}>
		{#snippet child({ props })}
			{#if command.href}
				<!-- eslint-disable svelte/no-navigation-without-resolve -- command hrefs are resolved where the command is created -->
				<a
					{...props}
					{...attributes}
					href={command.href()}
					target="_blank"
					rel="noopener noreferrer"
				>
					{@render content()}
				</a>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
			{:else}
				<button
					{...mergeProps(props, { onclick: () => command.run(source) })}
					{...attributes}
					type="button"
					disabled={command.enabled?.() === false}
					aria-pressed={command.active ? active : undefined}
					aria-keyshortcuts={ariaShortcutFor(command.id)}
				>
					{@render content()}
				</button>
			{/if}
		{/snippet}
	</Tip>
{/if}
