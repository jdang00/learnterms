import { cn } from '#lib/utils.js';

export type TokenTone = 'primary' | 'warning';

/** The editable phrases in the test sentence: tinted, dash-underlined, and scrubbable when numeric. */
export function tokenClass(tone: TokenTone, numeric = false) {
	return cn(
		'inline-block cursor-pointer rounded-lg px-[0.28em] py-[0.04em] align-baseline leading-[1.25] font-semibold whitespace-nowrap box-decoration-clone underline decoration-dashed decoration-2 underline-offset-[0.2em] transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60',
		tone === 'primary' &&
			'bg-primary/10 text-primary-ink decoration-primary-ink/35 hover:bg-primary/16 aria-expanded:bg-primary/20 data-scrubbing:bg-primary/22',
		tone === 'warning' &&
			'bg-warning/18 text-warning-ink decoration-warning-ink/40 hover:bg-warning/26 aria-expanded:bg-warning/30 data-scrubbing:bg-warning/32',
		numeric && 'cursor-ew-resize touch-pan-y font-mono tracking-tight tabular-nums select-none'
	);
}
