import { embed } from 'ai';
import type { Id } from '../_generated/dataModel';
import type { ActionCtx } from '../_generated/server';
import { EMBEDDING_MODEL } from '../aiModels';
import { openRouter } from '../questionStudio/shared';
import { documentNamespace, documentRag } from '../questionStudio/sourceRetrieval';
import type { AssistHit } from './loop';

export type SearchableDocument = { id: Id<'contentLib'>; title: string; alias: string };

// Index headers repeat the document and page on every chunk; the hit label already says both.
const CHUNK_HEADER = /^(Document|File|Page|Page section|Tables on page): .*$/gm;

/** Best pages across documents. One embedding per query; vector scores compare across documents, where hybrid rank scores don't. */
export async function searchDocuments(
	ctx: ActionCtx,
	documents: SearchableDocument[],
	query: string,
	limit: number
): Promise<AssistHit[]> {
	if (!documents.length) return [];
	const { embedding } = await embed({
		model: openRouter().embedding(EMBEDDING_MODEL),
		value: query.slice(0, 2000)
	});
	const results = await Promise.all(
		documents.map(async (doc) => {
			try {
				const search = await documentRag.search(ctx, {
					namespace: documentNamespace(doc.id),
					query: embedding,
					limit: 3,
					chunkContext: { before: 0, after: 1 },
					searchType: 'vector'
				});
				return search.results.flatMap((result) => {
					const page = Number(
						result.content.find((chunk) => chunk.metadata?.pageNumber)?.metadata?.pageNumber
					);
					if (!Number.isFinite(page) || page <= 0) return [];
					const text = result.content
						.map((chunk) => chunk.text.replace(CHUNK_HEADER, '').trim())
						.join('\n')
						.replace(/\n{3,}/g, '\n\n');
					return [{ alias: doc.alias, title: doc.title, page, text, score: result.score }];
				});
			} catch {
				return [];
			}
		})
	);
	const seen = new Set<string>();
	return results
		.flat()
		.sort((a, b) => b.score - a.score)
		.filter((hit) => {
			const key = `${hit.alias}:${hit.page}`;
			if (seen.has(key)) return false;
			seen.add(key);
			return true;
		})
		.slice(0, limit)
		.map(({ score: _score, ...hit }) => hit);
}
