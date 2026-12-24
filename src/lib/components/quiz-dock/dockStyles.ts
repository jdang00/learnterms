import { buttonVariants } from '#lib/components/ui/button/index.js';
import type { ButtonLook, CommandTone, QuizCommand } from './types';
import type { DockDisplay } from './layouts';

// Icon and label ink for a tone on the page (menus, readouts, the tools bar).
export const TONE_TEXT: Record<CommandTone, string> = {
	neutral: 'text-foreground/75',
	primary: 'text-primary-ink',
	success: 'text-success-ink',
	warning: 'text-warning-ink',
	secondary: 'text-secondary-ink',
	info: 'text-info-ink',
	accent: 'text-accent-ink',
	error: 'text-error-ink',
	highlighter: 'text-highlighter-ink',
	ember: 'text-ember-ink'
};

export const TONE_BADGE: Record<CommandTone, string> = {
	neutral: 'bg-foreground/5 text-foreground/80',
	primary: 'bg-primary/12 text-primary-ink',
	success: 'bg-success/14 text-success-ink',
	warning: 'bg-warning/18 text-warning-ink',
	secondary: 'bg-secondary/12 text-secondary-ink',
	info: 'bg-info/14 text-info-ink',
	accent: 'bg-accent/14 text-accent-ink',
	error: 'bg-error/14 text-error-ink',
	highlighter: 'bg-highlighter/30 text-highlighter-ink',
	ember: 'bg-ember/15 text-ember-ink'
};

export function lookFor(command: QuizCommand, active: boolean): ButtonLook {
	if (!active) return command.look;
	return command.activeLook ?? command.look;
}

export function dockButtonClass(command: QuizCommand, display: DockDisplay, active = false) {
	const { variant, tone } = lookFor(command, active);
	const circle = display === 'icon';
	return `${buttonVariants({ variant, tone, shape: circle ? 'circle' : 'pill' })} ${circle ? 'size-11' : 'h-11'}`;
}

// A big tappable tool in the phone Tools sheet. Callers add the active tone.
export const TOOL_TILE_CLASS =
	'flex min-h-20 w-full flex-col items-center justify-center gap-1.5 rounded-2xl border border-border text-sm font-medium active:scale-[0.97] px-2 transition-colors disabled:opacity-40';

export const READOUT_CLASS =
	'inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium tabular-nums text-foreground/80 bg-foreground/[0.06]';

export function isPassive(command: QuizCommand | undefined) {
	return command?.kind === 'readout' || command?.kind === 'meter';
}
