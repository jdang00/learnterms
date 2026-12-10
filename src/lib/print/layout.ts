// The flow of blocks a print document lays out, per mode. Pure.
import type { PrintSettings, PrintMode } from './settings';
import { type PrintItem, visibleMedia } from './questions';

export type QuestionPart = 'head' | 'media' | 'findings' | 'answers' | 'bank' | 'rationale';

export type PrintBlock =
	| { id: string; type: 'keygrid' }
	| {
			id: string;
			type: 'question';
			item: PrintItem;
			part: QuestionPart;
			keepWithNext: boolean;
			last: boolean;
	  }
	| { id: string; type: 'sheet'; items: PrintItem[] };

function questionParts(item: PrintItem, mode: PrintMode, settings: PrintSettings): QuestionPart[] {
	const parts: QuestionPart[] = ['head'];
	if (settings.images && visibleMedia(item, mode !== 'test').length) parts.push('media');
	if (settings.findings && item.findings.length) parts.push('findings');
	if (item.kind === 'matching' && settings.columns === 2) {
		// Narrow columns stack the prompts over the answer bank so each can move on.
		parts.push('answers', 'bank');
	} else if (item.kind !== 'free_response') parts.push('answers');
	else if (mode === 'test' && settings.responseLines > 0) parts.push('answers');
	const showRationale = settings.rationales || item.kind === 'free_response';
	if (mode !== 'test' && showRationale && item.rationale.trim()) parts.push('rationale');
	return parts;
}

export function mainBlocks(
	items: PrintItem[],
	mode: PrintMode,
	settings: PrintSettings
): PrintBlock[] {
	const blocks: PrintBlock[] = [];
	if (mode === 'key' && items.length) blocks.push({ id: 'keygrid', type: 'keygrid' });
	for (const item of items) {
		const parts = questionParts(item, mode, settings);
		parts.forEach((part, i) => {
			const last = i === parts.length - 1;
			blocks.push({
				id: `${item.id}:${part}`,
				type: 'question',
				item,
				part,
				// The stem, its images and findings stay with the answers; a rationale may move on.
				keepWithNext: !last && part !== 'answers',
				last
			});
		});
	}
	return blocks;
}

const SHEET_ROWS = 5;

export function answerSheetBlocks(items: PrintItem[]): PrintBlock[] {
	const blocks: PrintBlock[] = [];
	for (let i = 0; i < items.length; i += SHEET_ROWS) {
		blocks.push({ id: `sheet:${i}`, type: 'sheet', items: items.slice(i, i + SHEET_ROWS) });
	}
	return blocks;
}

/** Short plain choices sit two to a row; true/false sits on one line. */
export function choiceLayout(item: PrintItem, columns: number): 'list' | 'grid' | 'row' {
	if (item.kind === 'true_false') return 'row';
	const plain = item.choices.map((choice) => choice.html.replace(/<[^>]*>/g, '').trim());
	const rich = item.choices.some((choice) => /<(img|table|ul|ol|math)\b/i.test(choice.html));
	if (!rich && plain.length >= 4 && plain.every((text) => text.length <= (columns === 2 ? 16 : 26)))
		return 'grid';
	return 'list';
}
