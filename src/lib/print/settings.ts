import type { Infer } from 'convex/values';
import type { printSettingsValidator } from '../../convex/print/validators';

export type PrintSettings = Infer<typeof printSettingsValidator>;
export type PrintMode = 'test' | 'key' | 'study';
export type PaperSize = PrintSettings['paper'];

export const PRINT_MODES: Record<PrintMode, string> = {
	test: 'Test',
	key: 'Answer key',
	study: 'Study guide'
};

export function defaultPrintSettings(subtitle = ''): PrintSettings {
	return {
		paper: 'letter',
		columns: 1,
		textSize: 'medium',
		subtitle,
		dateLine: '',
		instructions: '',
		nameLine: true,
		idLine: false,
		points: 0,
		images: true,
		findings: true,
		rationales: true,
		answerSheet: false,
		responseLines: 6,
		versions: 1,
		shuffleChoices: true
	};
}

/** Page geometry in CSS pixels (96 per inch), so measured blocks and printed sheets agree. */
export const PAPER: Record<PaperSize, { label: string; width: number; height: number }> = {
	letter: { label: 'Letter', width: 816, height: 1056 },
	a4: { label: 'A4', width: 793.7, height: 1122.5 }
};

export const PAGE_MARGIN = { x: 64, top: 52, bottom: 48 };
export const FOOTER = 30;
export const COLUMN_GAP = 28;

export const TEXT_SIZE: Record<PrintSettings['textSize'], string> = {
	small: '9.5pt',
	medium: '10.5pt',
	large: '12pt'
};

export function contentBox(settings: Pick<PrintSettings, 'paper' | 'columns'>) {
	const paper = PAPER[settings.paper];
	const width = paper.width - PAGE_MARGIN.x * 2;
	const columnWidth =
		settings.columns === 2 ? Math.floor((width - COLUMN_GAP) / 2) : Math.floor(width);
	return {
		width,
		columnWidth,
		// Every page carries the footer.
		height: paper.height - PAGE_MARGIN.top - PAGE_MARGIN.bottom - FOOTER
	};
}

export function printFileName(title: string, mode: PrintMode, version: string | null = null) {
	const parts = [title.trim() || 'Questions'];
	if (version) parts.push(`Version ${version}`);
	if (mode !== 'test') parts.push(PRINT_MODES[mode]);
	return parts.join(' – ');
}
