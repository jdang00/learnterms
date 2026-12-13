export function uniqueSortedNumbers(values: number[]) {
	return [
		...new Set(values.filter((value) => Number.isFinite(value)).map((value) => Math.floor(value)))
	].sort((a, b) => a - b);
}

// A numeric interval such as "<70 or >100" is text, even when pasted into rich content.
export const HTML_TAG = /<!--[\s\S]*?-->|<\/?[a-z][\w:-]*(?:\s[^<>]*)?\/?>/gi;

export function normalizeText(value: string) {
	return String(value ?? '')
		.toLowerCase()
		.replace(HTML_TAG, ' ')
		.replace(/&[a-z0-9#]+;/gi, ' ')
		.replace(/[^a-z0-9\s]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

export function cleanPlainText(value: string, maxLength: number) {
	return String(value ?? '')
		.replace(HTML_TAG, ' ')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, maxLength);
}
