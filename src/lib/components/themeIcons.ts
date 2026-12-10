import type { LucideIcon } from '@lucide/svelte';
import Sun from '@lucide/svelte/icons/sun';
import Moon from '@lucide/svelte/icons/moon';
import ClipboardCheck from '@lucide/svelte/icons/clipboard-check';
import type { ThemeMode } from '#lib/theme.svelte.js';

export const THEME_ICONS: Record<ThemeMode, LucideIcon> = {
	light: Sun,
	dark: Moon,
	examplify: ClipboardCheck
};
