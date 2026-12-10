import type { Id } from './_generated/dataModel';
import type { QueryCtx, MutationCtx } from './_generated/server';
import { requireCurrentUser } from './access';
import { r2 } from './r2Documents';

type ReadCtx = QueryCtx | MutationCtx;

export async function requireMediaModule(ctx: ReadCtx, moduleId: Id<'module'>, write = false) {
	const user = await requireCurrentUser(ctx);
	const module = await ctx.db.get(moduleId);
	const classDoc = module ? await ctx.db.get(module.classId) : null;
	const cohort = classDoc ? await ctx.db.get(classDoc.cohortId) : null;
	if (
		!module ||
		module.deletedAt ||
		!classDoc ||
		classDoc.deletedAt ||
		!cohort ||
		cohort.deletedAt ||
		(user.role !== 'dev' && user.cohortId !== cohort._id) ||
		(write && !['dev', 'admin', 'curator'].includes(user.role ?? ''))
	) {
		throw new Error('Question media access denied');
	}
	return { user, module, classDoc, cohortId: cohort._id };
}

export async function requireMediaQuestion(
	ctx: ReadCtx,
	questionId: Id<'question'>,
	write = false
) {
	const question = await ctx.db.get(questionId);
	if (!question || question.deletedAt) throw new Error('Question not found');
	const scope = await requireMediaModule(ctx, question.moduleId, write);
	return { ...scope, question };
}

export async function requireOwnedUpload(ctx: ReadCtx, uploadId: Id<'questionMediaUploads'>) {
	const upload = await ctx.db.get(uploadId);
	if (!upload) throw new Error('Image upload not found');
	const scope = await requireMediaModule(ctx, upload.moduleId, true);
	if (upload.uploadedBy !== scope.user._id || upload.cohortId !== scope.cohortId) {
		throw new Error('Image upload access denied');
	}
	return upload;
}

/** Live media for a question in display order, with R2 links signed for an hour. */
export async function listQuestionMedia(
	ctx: ReadCtx,
	questionId: Id<'question'>,
	cohortId: Id<'cohort'>
) {
	const media = await ctx.db
		.query('questionMedia')
		.withIndex('by_questionId_deletedAt', (q) =>
			q.eq('questionId', questionId).eq('deletedAt', undefined)
		)
		.take(1000);
	return await Promise.all(
		media
			.sort((a, b) => a.order - b.order)
			.map(async (item) => {
				if (item.metadata.storageProvider !== 'r2') return item;
				if (!item.metadata.r2Key || item.metadata.cohortId !== cohortId)
					throw new Error('Image storage scope mismatch');
				return { ...item, url: await r2.getUrl(item.metadata.r2Key, { expiresIn: 60 * 60 }) };
			})
	);
}
