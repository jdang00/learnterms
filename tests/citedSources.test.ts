import { describe, expect, test } from 'bun:test';
import type { Id } from '../src/convex/_generated/dataModel';
import {
	citedSources,
	pageRuns,
	runLabel,
	sourceDisplayTitle
} from '#lib/utils/questionSources.js';

const doc = (id: string) => id as Id<'contentLib'>;
const quote = (pageNumber: number) => ({
	pageNumber,
	noteFile: 'Glaucoma.pdf',
	quote: `q${pageNumber}`
});
const generation = {
	sourceDocumentId: doc('a'),
	sourcePageNumbers: [1],
	sourceCitations: [quote(4), quote(2), quote(4)]
};

describe('citedSources', () => {
	test('the AI citation is read from its quotes when nothing else is cited', () => {
		expect(citedSources({ generation })).toEqual([
			{
				sourceDocumentId: doc('a'),
				sourceTitle: 'Glaucoma.pdf',
				sourcePageNumbers: [2, 4],
				sourceCitations: [quote(4), quote(2), quote(4)]
			}
		]);
	});

	test('a curator list wins, keeps order, drops repeats and bad pages, and borrows AI quotes', () => {
		const cited = citedSources({
			generation,
			source: { sourceDocumentId: doc('legacy'), sourcePageNumbers: [1], sourceTitle: 'Old' },
			sources: [
				{ sourceDocumentId: doc('b'), sourcePageNumbers: [9, 0, 9], sourceTitle: 'Atlas' },
				{ sourceDocumentId: doc('a'), sourcePageNumbers: [4], sourceTitle: 'Glaucoma' },
				{ sourceDocumentId: doc('b'), sourcePageNumbers: [3], sourceTitle: 'Atlas' },
				{ sourceDocumentId: doc('c'), sourcePageNumbers: [1.5], sourceTitle: 'Empty' }
			]
		});
		expect(cited.map((s) => [s.sourceTitle, s.sourcePageNumbers])).toEqual([
			['Atlas', [9]],
			['Glaucoma', [4]]
		]);
		expect(cited[1].sourceCitations).toEqual([quote(4), quote(4)]);
	});

	test('an empty curator list hides the AI citation; the legacy source still reads', () => {
		expect(citedSources({ generation, sources: [] })).toEqual([]);
		expect(
			citedSources({
				generation,
				source: { sourceDocumentId: doc('b'), sourcePageNumbers: [3], sourceTitle: 'Atlas' }
			}).map((s) => s.sourceDocumentId)
		).toEqual([doc('b')]);
		expect(citedSources(undefined)).toEqual([]);
	});
});

test('page runs and labels', () => {
	expect(pageRuns([7, 2, 1, 3, 3]).map(runLabel)).toEqual(['pp. 1–3', 'p. 7']);
	expect(sourceDisplayTitle('Lecture 4.PDF')).toBe('Lecture 4');
});
