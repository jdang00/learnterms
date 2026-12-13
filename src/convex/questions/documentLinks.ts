import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx } from '../_generated/server';
import { citedSources, MAX_SOURCE_DOCUMENTS } from '../../lib/utils/questionSources';

/** Convex indexes a scalar AI source directly. Manual sources are a list of up to eight.
 * Index only those edges, then use the live question to resolve overrides and pages. */
export async function syncManualLinks(
	ctx: MutationCtx,
	questionId: Id<'question'>,
	metadata: Doc<'question'>['metadata']
) {
	const documents = new Set(
		citedSources({ sources: metadata.sources, source: metadata.source }).map(
			(s) => s.sourceDocumentId
		)
	);
	if (documents.size > MAX_SOURCE_DOCUMENTS) throw Error('Too many citation documents');
	const previous = await ctx.db
		.query('questionDocumentLinks')
		.withIndex('by_question', (q) => q.eq('questionId', questionId))
		.take(MAX_SOURCE_DOCUMENTS + 1);
	let changed = 0;
	for (const link of previous) {
		if (documents.delete(link.documentId)) continue;
		await ctx.db.delete(link._id);
		changed++;
	}
	for (const documentId of documents) {
		await ctx.db.insert('questionDocumentLinks', { documentId, questionId });
		changed++;
	}
	return changed;
}

export async function forgetManualLinks(ctx: MutationCtx, question: Doc<'question'>) {
	if (question.metadata.source || question.metadata.sources)
		await syncManualLinks(ctx, question._id, {});
}
