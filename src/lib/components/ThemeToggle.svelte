<script lang="ts">
	import { theme, THEME_LABELS, THEME_MODES, type ThemeMode } from '#lib/theme.svelte.js';
	import { THEME_ICONS } from './themeIcons.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';

	interface Props {
		size?: 'sm' | 'md' | 'lg';
		variant?: 'ghost' | 'outline' | 'primary';
		class?: string;
	}

	const { size = 'md', variant = 'ghost', class: className = '' }: Props = $props();

	const looks = {
		ghost: { variant: 'ghost', tone: 'neutral' },
		outline: { variant: 'outline', tone: 'neutral' },
		primary: { variant: 'solid', tone: 'primary' }
	} as const;
	const iconSize = $derived(size === 'sm' ? 16 : size === 'lg' ? 24 : 20);
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}
			<Button
				{...props}
				variant={looks[variant].variant}
				tone={looks[variant].tone}
				{size}
				shape="circle"
				class="relative overflow-hidden {className}"
				aria-label="Theme: {THEME_LABELS[theme.current]}"
				tooltip="Theme"
			>
				{#each THEME_MODES as mode (mode)}
					{@const Icon = THEME_ICONS[mode]}
					<span
						class="absolute inset-0 flex items-center justify-center transition-all duration-300 ease-in-out {theme.current ===
						mode
							? 'opacity-100 rotate-0'
							: 'opacity-0 -rotate-90'}"
					>
						<Icon size={iconSize} />
					</span>
				{/each}
			</Button>
		{/snippet}
	</DropdownMenu.Trigger>
	<DropdownMenu.Content align="end" class="w-44">
		<DropdownMenu.RadioGroup
			value={theme.current}
			onValueChange={(value) => theme.set(value as ThemeMode)}
		>
			{#each THEME_MODES as mode (mode)}
				{@const Icon = THEME_ICONS[mode]}
				<DropdownMenu.RadioItem value={mode}>
					<Icon size={16} />
					{THEME_LABELS[mode]}
				</DropdownMenu.RadioItem>
			{/each}
		</DropdownMenu.RadioGroup>
	</DropdownMenu.Content>
</DropdownMenu.Root>
