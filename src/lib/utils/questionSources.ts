import type { Id } from '../../convex/_generated/dataModel';

/** Most documents one question can cite. */
export const MAX_SOURCE_DOCUMENTS = 8;

export type SourceCitationLike = { pageNumber: number; noteFile: string; quote?: string };

type SourceLike<C extends SourceCitationLike> = {
	sourceDocumentId?: Id<'contentLib'>;
	sourceTitle?: string;
	sourcePageNumbers?: number[];
	sourceCitations?: C[];
};

export type SourceHolder<C extends SourceCitationLike = SourceCitationLike> = {
	sources?: SourceLike<C>[];
	source?: SourceLike<C>;
	generation?: SourceLike<C>;
};

export type CitedSource<C extends SourceCitationLike = SourceCitationLike> = {
	sourceDocumentId: Id<'contentLib'>;
	sourceTitle: string;
	sourcePageNumbers: number[];
	sourceCitations: C[];
};

const isPage = (page: number) => Number.isInteger(page) && page > 0;

/**
 * The documents a question cites, in order. A curator's list (`sources`, or the legacy single
 * `source`) replaces the AI citation, but AI quotes stay attached to their document's pages.
 */
export function citedSources<C extends SourceCitationLike = SourceCitationLike>(
	holder: SourceHolder<C> | null | undefined
): CitedSource<C>[] {
	if (!holder) return [];
	const ai = holder.generation;
	const list = holder.sources ?? (holder.source ? [holder.source] : ai ? [ai] : []);
	const seen = new Set<string>();
	const cited: CitedSource<C>[] = [];
	for (const entry of list) {
		const id = entry.sourceDocumentId;
		if (!id || seen.has(id)) continue;
		const own = entry.sourceCitations ?? [];
		const citations = own.length
			? own
			: ai?.sourceDocumentId === id
				? (ai.sourceCitations ?? [])
				: [];
		const numbers = own.length
			? own.map((citation) => citation.pageNumber)
			: (entry.sourcePageNumbers ?? []);
		const pages = [...new Set(numbers.filter(isPage))].sort((a, b) => a - b);
		if (!pages.length) continue;
		seen.add(id);
		cited.push({
			sourceDocumentId: id,
			sourceTitle:
				entry.sourceTitle?.trim() ||
				citations.map((citation) => citation.noteFile?.trim()).find(Boolean) ||
				'',
			sourcePageNumbers: pages,
			sourceCitations: citations.filter((citation) => pages.includes(citation.pageNumber))
		});
	}
	return cited;
}

/** Uploaded filenames make up most titles, so drop the extension for display. */
export function sourceDisplayTitle(title: string) {
	return title.replace(/\.(pdf|docx?|pptx?|txt|md)$/i, '').trim();
}

/** Consecutive pages read as one range: [1, 2, 3, 7] → "pp. 1–3, 7". */
export function pageRuns(pages: number[]) {
	const runs: Array<{ start: number; end: number }> = [];
	for (const page of [...pages].sort((a, b) => a - b)) {
		const run = runs.at(-1);
		if (run && page === run.end + 1) run.end = page;
		else if (!run || page > run.end) runs.push({ start: page, end: page });
	}
	return runs;
}

export function runLabel(run: { start: number; end: number }) {
	return run.start === run.end ? `p. ${run.start}` : `pp. ${run.start}–${run.end}`;
}
