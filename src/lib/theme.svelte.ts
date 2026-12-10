import { dark } from '@clerk/ui/themes';
import { browser } from '$app/env';

export const THEME_MODES = ['light', 'dark', 'examhard'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

export const THEME_LABELS: Record<ThemeMode, string> = {
	light: 'Light',
	dark: 'Dark',
	examhard: 'ExamHard'
};

// Tints the browser chrome (and the installed app's status bar) to match the page background.
const CHROME_COLOR: Record<ThemeMode, string> = {
	light: '#ffffff',
	dark: '#1d232a',
	examhard: '#2c4050'
};

// Clerk's own widgets follow the exam look: blue actions, square corners, Arial.
const EXAM_HARD_CLERK = {
	variables: {
		colorPrimary: '#218eb9',
		colorForeground: '#292d32',
		fontFamily: 'Arial, Helvetica, sans-serif',
		borderRadius: '4px'
	}
};

function isThemeMode(value: unknown): value is ThemeMode {
	return THEME_MODES.includes(value as ThemeMode);
}

// The exam theme shipped under an earlier id; carry those devices over.
const RENAMED_MODES: Record<string, ThemeMode> = { examplify: 'examhard' };

function applyTheme(theme: ThemeMode) {
	document.documentElement.setAttribute('data-theme', theme);
	document.querySelector('meta[name="theme-color"]')?.setAttribute('content', CHROME_COLOR[theme]);
}

class ThemeState {
	current = $state<ThemeMode>('light');

	get isDark() {
		return this.current === 'dark';
	}

	get isExamHard() {
		return this.current === 'examhard';
	}

	/** Light or dark, for libraries that only know those two. */
	get scheme(): 'light' | 'dark' {
		return this.current === 'dark' ? 'dark' : 'light';
	}

	get clerkAppearance() {
		if (this.current === 'dark') return { theme: dark };
		if (this.current === 'examhard') return EXAM_HARD_CLERK;
		return {};
	}

	init() {
		if (!browser) return;
		const stored = localStorage.getItem('theme');
		const saved = (stored && RENAMED_MODES[stored]) ?? stored;
		const mode: ThemeMode = isThemeMode(saved) ? saved : 'light';
		if (saved !== stored) localStorage.setItem('theme', mode);
		this.current = mode;
		applyTheme(mode);
	}

	toggle() {
		this.set(this.current === 'dark' ? 'light' : 'dark');
	}

	set(mode: ThemeMode) {
		this.current = mode;
		if (!browser) return;
		localStorage.setItem('theme', mode);
		applyTheme(mode);
	}
}

export const theme = new ThemeState();
