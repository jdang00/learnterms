import { v } from 'convex/values';
import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx, QueryCtx } from '../_generated/server';
import { authCuratorMutation, authCuratorQuery } from '../authQueries';
import { requireClassStaff } from '../access';
import { hasPro } from '../polar';
import { listQuestionMedia } from '../questionMediaAccess';
import { MODULE_QUESTION_READ_LIMIT } from '../questions/shared';
import { defaultPrintSettings } from '../../lib/print/settings';
import { getRationale } from '../../lib/utils/rationale';
import { MAX_PRINT_QUESTIONS, MAX_VERSIONS, printSettingsValidator } from './validators';

async function requireDocument(
	ctx: (QueryCtx | MutationCtx) & { user: Doc<'users'> },
	documentId: Id<'printDocuments'>
) {
	const document = await ctx.db.get(documentId);
	if (!document) throw new Error('Print document not found');
	const classDoc = await requireClassStaff(ctx, document.classId);
	return { document, classDoc };
}

async function requirePro(ctx: (QueryCtx | MutationCtx) & { user: Doc<'users'> }) {
	if (!(await hasPro(ctx, ctx.user))) throw new Error('Printing is a Pro feature');
}

async function liveQuestion(ctx: QueryCtx, questionId: Id<'question'>, classId: Id<'class'>) {
	const question = await ctx.db.get(questionId);
	if (!question || question.deletedAt) return null;
	const module = await ctx.db.get(question.moduleId);
	return module && !module.deletedAt && module.classId === classId ? question : null;
}

export const list = authCuratorQuery({
	args: { classId: v.id('class') },
	handler: async (ctx, { classId }) => {
		await requireClassStaff(ctx, classId);
		const documents = await ctx.db
			.query('printDocuments')
			.withIndex('by_classId_updatedAt', (q) => q.eq('classId', classId))
			.order('desc')
			.take(100);
		return documents.map((document) => ({
			_id: document._id,
			title: document.title,
			questionCount: document.questionIds.length,
			updatedAt: document.updatedAt,
			printedAt: document.printedAt ?? null
		}));
	}
});

export const get = authCuratorQuery({
	args: { documentId: v.id('printDocuments') },
	handler: async (ctx, { documentId }) => {
		const { document, classDoc } = await requireDocument(ctx, documentId);
		await requirePro(ctx);
		const questions = [];
		let missing = 0;
		for (const questionId of document.questionIds) {
			const question = await liveQuestion(ctx, questionId, document.classId);
			if (!question) {
				missing++;
				continue;
			}
			const media = await listQuestionMedia(ctx, question._id, classDoc.cohortId);
			questions.push({
				_id: question._id,
				type: question.type,
				stem: question.stem,
				options: question.options,
				correctAnswers: question.correctAnswers,
				rationale: getRationale(question),
				examFindings: question.examFindings ?? [],
				updatedAt: question.updatedAt,
				media: media.map((item) => ({
					_id: item._id,
					url: item.url,
					altText: item.altText,
					caption: item.caption ?? '',
					showOnSolution: item.showOnSolution ?? false
				}))
			});
		}
		const printedAt = document.printedAt;
		return {
			_id: document._id,
			classId: document.classId,
			title: document.title,
			settings: document.settings,
			printedAt: printedAt ?? null,
			updatedAt: document.updatedAt,
			className: classDoc.name,
			classCode: classDoc.code,
			questions,
			missing,
			editedSincePrint: printedAt ? questions.filter((q) => q.updatedAt > printedAt).length : 0
		};
	}
});

export const create = authCuratorMutation({
	args: { classId: v.id('class'), moduleIds: v.array(v.id('module')), title: v.string() },
	handler: async (ctx, { classId, moduleIds, title }) => {
		const classDoc = await requireClassStaff(ctx, classId);
		await requirePro(ctx);
		if (moduleIds.length === 0 || moduleIds.length > 100) throw new Error('Choose 1–100 modules');
		const modules = [];
		for (const moduleId of new Set(moduleIds)) {
			const module = await ctx.db.get(moduleId);
			if (!module || module.deletedAt || module.classId !== classId)
				throw new Error('Module not found');
			modules.push(module);
		}
		modules.sort((a, b) => a.order - b.order);

		const questionIds: Id<'question'>[] = [];
		for (const module of modules) {
			const questions = await ctx.db
				.query('question')
				.withIndex('by_moduleId_order', (q) => q.eq('moduleId', module._id))
				.take(MODULE_QUESTION_READ_LIMIT);
			for (const question of questions) {
				if (question.deletedAt || question.status !== 'published') continue;
				if (questionIds.length >= MAX_PRINT_QUESTIONS) break;
				questionIds.push(question._id);
			}
		}
		if (questionIds.length === 0) throw new Error('Those modules have no published questions');

		const now = Date.now();
		return await ctx.db.insert('printDocuments', {
			classId,
			cohortId: classDoc.cohortId,
			createdBy: ctx.user._id,
			title: title.trim().slice(0, 120) || (modules.length === 1 ? modules[0].title : 'Exam'),
			questionIds,
			settings: defaultPrintSettings(`${classDoc.code} · ${classDoc.name}`),
			updatedAt: now
		});
	}
});

export const update = authCuratorMutation({
	args: {
		documentId: v.id('printDocuments'),
		title: v.optional(v.string()),
		settings: v.optional(printSettingsValidator),
		questionIds: v.optional(v.array(v.id('question')))
	},
	handler: async (ctx, { documentId, title, settings, questionIds }) => {
		const { document } = await requireDocument(ctx, documentId);
		const patch: Partial<Doc<'printDocuments'>> = { updatedAt: Date.now() };
		if (title !== undefined) patch.title = title.trim().slice(0, 120) || document.title;
		if (settings) {
			patch.settings = {
				...settings,
				subtitle: settings.subtitle.slice(0, 200),
				dateLine: settings.dateLine.slice(0, 80),
				instructions: settings.instructions.slice(0, 2000),
				points: Math.min(100, Math.max(0, Math.round(settings.points * 2) / 2)),
				responseLines: Math.min(30, Math.max(0, Math.round(settings.responseLines))),
				versions: Math.min(MAX_VERSIONS, Math.max(1, Math.round(settings.versions ?? 1)))
			};
		}
		if (questionIds) {
			// Reorder and remove only; new questions come from the module picker on the server.
			const allowed = new Set(document.questionIds);
			if (
				questionIds.some((id) => !allowed.has(id)) ||
				new Set(questionIds).size !== questionIds.length
			)
				throw new Error('Questions can only be reordered or removed');
			patch.questionIds = questionIds;
		}
		await ctx.db.patch(documentId, patch);
		return null;
	}
});

export const markPrinted = authCuratorMutation({
	args: { documentId: v.id('printDocuments') },
	handler: async (ctx, { documentId }) => {
		await requireDocument(ctx, documentId);
		await ctx.db.patch(documentId, { printedAt: Date.now() });
		return null;
	}
});

export const remove = authCuratorMutation({
	args: { documentId: v.id('printDocuments') },
	handler: async (ctx, { documentId }) => {
		await requireDocument(ctx, documentId);
		await ctx.db.delete(documentId);
		return null;
	}
});
