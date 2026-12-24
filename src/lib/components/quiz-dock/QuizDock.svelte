<script lang="ts">
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import ArrowUpWideNarrow from '@lucide/svelte/icons/arrow-up-wide-narrow';
	import Check from '@lucide/svelte/icons/check';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
	import X from '@lucide/svelte/icons/x';
	import type { Snippet } from 'svelte';
	import { Confetti } from 'svelte-confetti';
	import Sheet from '#lib/components/Sheet.svelte';
	import StudyFooter, { type FooterStep } from '#lib/components/study/StudyFooter.svelte';
	import DockButton from './DockButton.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import { getQuizCommands, isCommandShown } from './commands.svelte';
	import { getDockPreferences } from './dockPreferences.svelte';
	import { isPassive, TONE_TEXT } from './dockStyles';
	import {
		DEFAULT_DOCK,
		DIVIDER_ID,
		displayFor,
		phoneRowFit,
		type DockDisplay,
		type DockItem
	} from './layouts';
	import type { QuizCommand } from './types';

	// The quiz footer's tools: a labeled row on desktop, one row of icons plus More on phones.
	let {
		celebrate = false,
		above
	}: {
		celebrate?: boolean;
		above?: Snippet;
	} = $props();

	const registry = getQuizCommands();
	const preferences = getDockPreferences();

	let showConfetti = $state(false);
	$effect(() => {
		if (!celebrate) return;
		showConfetti = true;
		const timer = setTimeout(() => (showConfetti = false), 1200);
		return () => {
			clearTimeout(timer);
			showConfetti = false;
		};
	});

	const config = $derived(preferences?.layout ?? DEFAULT_DOCK);

	type Slot = { key: string; display: DockDisplay; command: QuizCommand | null };
	function shownCommand(id: string) {
		const command = registry?.get(id);
		return isCommandShown(command) ? command : null;
	}

	// Dividers only separate tools, so ones left at an edge or doubled up are dropped.
	const slots = $derived(
		config.items
			.map((item: DockItem): Slot => ({ ...item, command: shownCommand(item.id) }))
			.filter((slot, index) => slot.command || config.items[index].id === DIVIDER_ID)
			.filter((slot, index, all) => slot.command || (index > 0 && all[index + 1]?.command))
	);
	const overflow = $derived(
		config.overflow.map(shownCommand).filter((command) => command !== null)
	);

	// Phones get one fixed row (see phoneRowFit); whatever doesn't fit folds into More.
	let rowWidth = $state(0);
	const phone = $derived.by(() => {
		const tools = slots.filter((slot): slot is Slot & { command: QuizCommand } =>
			Boolean(slot.command)
		);
		const fit = phoneRowFit(
			tools.map(({ command }) => ({ id: command.id, passive: isPassive(command) })),
			rowWidth || 264
		);
		return {
			shown: tools.filter((_, index) => fit.has(index)),
			more: [
				...tools.filter((_, index) => !fit.has(index)).map((slot) => slot.command),
				...overflow
			]
		};
	});
	let moreOpen = $state(false);

	function stepFor(id: 'previous' | 'next'): FooterStep {
		const command = registry?.get(id);
		return {
			label: command?.label(),
			disabled: !command || command.enabled?.() === false,
			run: () => void command?.run('button')
		};
	}

	const checkOutcome = $derived(registry?.get('check')?.outcome?.() ?? null);
	const nextCommand = $derived(registry?.get('next'));
	let shaking = $state(false);
	let shakeTimer: ReturnType<typeof setTimeout> | undefined;
	function shake() {
		clearTimeout(shakeTimer);
		shaking = false;
		requestAnimationFrame(() => (shaking = true));
		shakeTimer = setTimeout(() => (shaking = false), 450);
		navigator.vibrate?.([8, 60, 8]);
	}
	$effect(() => {
		if (!checkOutcome || checkOutcome === 'answered') return;
		if (checkOutcome === 'correct') navigator.vibrate?.(12);
		else shake();
	});
</script>

{#snippet phoneCheck(command: QuizCommand, display: DockDisplay)}
	{#if (checkOutcome === 'correct' || checkOutcome === 'answered') && nextCommand}
		<Button
			tone={checkOutcome === 'correct' ? 'success' : 'primary'}
			class="h-11 min-w-28 flex-1 gap-1.5"
			disabled={nextCommand.enabled?.() === false}
			aria-label={checkOutcome === 'correct' ? 'Correct. Next question' : 'Next question'}
			onclick={() => nextCommand.run('mobile')}
		>
			{#if checkOutcome === 'correct'}<Check size={18} strokeWidth={3} />Correct{:else}Next{/if}
			<ArrowRight size={18} class="opacity-80" />
		</Button>
	{:else if checkOutcome === 'incorrect'}
		<!-- Stays until the answer changes; re-checking the same answer would only log another miss. -->
		<Button
			tone="error"
			class="h-11 min-w-28 flex-1 gap-1.5 {shaking ? 'dock-shake' : ''}"
			aria-label="Incorrect. Change your answer, then check again"
			onclick={shake}
		>
			<X size={18} strokeWidth={3} />Incorrect
		</Button>
	{:else}
		<DockButton {command} {display} source="mobile" class="min-w-28 flex-1" />
	{/if}
{/snippet}

<StudyFooter label="Quiz controls" {above} previous={stepFor('previous')} next={stepFor('next')}>
	{#if showConfetti}
		<div class="pointer-events-none absolute -top-8 left-1/2 z-[65] size-0">
			<Confetti />
		</div>
	{/if}

	<div
		class="flex min-w-0 flex-1 items-center justify-center gap-1 md:hidden"
		bind:clientWidth={rowWidth}
	>
		{#each phone.shown as { key, command, display } (key)}
			{#if command.id === 'check'}
				{@render phoneCheck(command, displayFor(command.id, display, 'mobile'))}
			{:else}
				<DockButton {command} display={displayFor(command.id, display, 'mobile')} source="mobile" />
			{/if}
		{/each}
		{#if phone.more.length || preferences}
			<Button
				variant="ghost"
				tone="neutral"
				shape="circle"
				class="size-11"
				aria-label="More quiz options"
				aria-haspopup="dialog"
				onclick={() => (moreOpen = true)}
			>
				<Ellipsis size={20} />
			</Button>
		{/if}
	</div>

	<!-- A packed layout on a narrow window scrolls instead of pushing Previous and Next away. -->
	<div
		class="-m-1 hidden min-w-0 flex-1 items-center gap-2 overflow-x-auto p-1 [scrollbar-width:none] md:flex"
	>
		{#each slots as { key, command, display } (key)}
			{#if command}
				<DockButton {command} {display} source="button" />
			{:else}
				<span class="mx-1 h-7 w-px shrink-0 bg-border" aria-hidden="true"></span>
			{/if}
		{/each}

		{#if overflow.length > 0}
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						<Button
							{...props}
							variant="ghost"
							tone="neutral"
							shape="circle"
							class="size-11"
							aria-label="More quiz options"
							tooltip="More"
						>
							<ArrowUpWideNarrow size={19} />
						</Button>
					{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content side="top" align="start" sideOffset={10} class="w-56">
					{#each overflow as command (command.id)}
						{@const active = command.active?.() ?? false}
						{@const Icon = active && command.activeIcon ? command.activeIcon : command.icon}
						{@const value = command.menuValue?.()}
						{#if command.href}
							<DropdownMenu.Item>
								{#snippet child({ props })}
									<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved at command creation -->
									<a
										{...props}
										href={command.href?.()}
										target="_blank"
										rel="noopener noreferrer"
										title={command.description}
									>
										<Icon size={16} class={TONE_TEXT[command.tone]} />{command.name}
									</a>
									<!-- eslint-enable svelte/no-navigation-without-resolve -->
								{/snippet}
							</DropdownMenu.Item>
						{:else}
							<DropdownMenu.Item
								class={command.tone === 'error' ? 'text-error-ink' : ''}
								title={command.detail?.() ?? command.description}
								disabled={command.enabled?.() === false}
								onSelect={() => command.run('button')}
							>
								<Icon size={16} class={TONE_TEXT[command.tone]} />
								<span class="flex-1">{command.name}</span>
								{#if value}
									<span class="text-xs tabular-nums text-foreground/55">{value}</span>
								{:else if active}
									<Badge size="xs" tone={command.tone}>On</Badge>
								{/if}
							</DropdownMenu.Item>
						{/if}
					{/each}
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		{/if}

		{#if preferences}
			<Button
				variant="ghost"
				tone="neutral"
				shape="circle"
				class="size-11 text-foreground/45 hover:text-foreground"
				aria-label="Customize dock"
				onclick={() => preferences.open()}
				tooltip="Customize dock"
			>
				<SlidersHorizontal size={16} />
			</Button>
		{/if}
	</div>
</StudyFooter>

<Sheet bind:open={moreOpen} title="More">
	<ul class="-mx-2 flex flex-col">
		{#each phone.more as command (command.id)}
			{@const active = command.active?.() ?? false}
			{@const Icon = active && command.activeIcon ? command.activeIcon : command.icon}
			{@const value = isPassive(command) ? command.label() : command.menuValue?.()}
			<li>
				{#if command.href}
					<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved at command creation -->
					<a
						href={command.href()}
						target="_blank"
						rel="noopener noreferrer"
						class="flex min-h-12 items-center gap-3 rounded-xl px-2 active:bg-muted"
					>
						<Icon size={20} class={TONE_TEXT[command.tone]} />
						<span class="flex-1">{command.name}</span>
					</a>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
				{:else if isPassive(command)}
					<div class="flex min-h-12 items-center gap-3 px-2">
						<Icon size={20} class={TONE_TEXT[command.tone]} />
						<span class="flex-1">{command.name}</span>
						<span class="text-sm tabular-nums text-foreground/60">{value}</span>
					</div>
				{:else}
					<button
						type="button"
						class="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left active:bg-muted disabled:opacity-40 {command.tone ===
						'error'
							? 'text-error-ink'
							: ''}"
						aria-pressed={command.active ? active : undefined}
						disabled={command.enabled?.() === false}
						onclick={() => {
							moreOpen = false;
							void command.run('mobile');
						}}
					>
						<Icon size={20} class={TONE_TEXT[command.tone]} />
						<span class="flex-1">{command.name}</span>
						{#if value}
							<span class="text-sm tabular-nums text-foreground/60">{value}</span>
						{:else if active}
							<Badge tone={command.tone}>On</Badge>
						{/if}
					</button>
				{/if}
			</li>
		{/each}
	</ul>
	{#if preferences}
		<Button
			variant="ghost"
			tone="neutral"
			class="mt-2 h-11 w-full text-foreground/70"
			onclick={() => {
				moreOpen = false;
				preferences.open();
			}}
		>
			<SlidersHorizontal size={16} /> Customize dock
		</Button>
	{/if}
</Sheet>

<style>
	:global(.dock-shake) {
		animation: dock-shake 400ms ease-in-out;
	}
	@keyframes -global-dock-shake {
		0%,
		100% {
			translate: 0;
		}
		20%,
		60% {
			translate: -6px 0;
		}
		40%,
		80% {
			translate: 6px 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		:global(.dock-shake) {
			animation: none;
		}
	}
</style>
