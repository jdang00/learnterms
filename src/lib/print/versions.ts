// A/B versions of a printed test. Version A keeps the saved order; later versions shuffle the
// questions and, when allowed, the choices. Deterministic per document, so a test and its key
// always agree. Pure.
import { shuffledWithSeed } from '#lib/utils/seededShuffle.js';
import { letter, type PrintItem } from './questions.js';

export { MAX_VERSIONS } from '../../convex/print/validators';

export function versionLabel(index: number) {
	return letter(index);
}

// Choices that point at other choices only make sense in their written order.
const ANCHORED = [
	/\b(all|none|both|neither)\b(\s+of)?(\s+the)?\s+(above|these|choices|options|answers)\b/i,
	/^\s*(both|neither)\b/i,
	/\b[A-F]\s*(,|and|&|or)\s*[A-F]\b(?!\w)/
];

function plain(html: string) {
	return html
		.replace(/<[^>]*>/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

export function canShuffleChoices(item: PrintItem) {
	if (item.kind !== 'single' && item.kind !== 'multi') return false;
	return !item.choices.some((choice) => ANCHORED.some((re) => re.test(plain(choice.html))));
}

export function versionItems(
	items: PrintItem[],
	version: number,
	seed: string,
	shuffleChoices: boolean
): PrintItem[] {
	if (version <= 0) return items;
	const label = versionLabel(version);
	return shuffledWithSeed(items, `${seed}:${label}`).map((item, index) => ({
		...item,
		number: index + 1,
		choices:
			shuffleChoices && canShuffleChoices(item)
				? shuffledWithSeed(item.choices, `${seed}:${label}:${item.id}`).map((choice, i) => ({
						...choice,
						letter: letter(i)
					}))
				: item.choices
	}));
}
