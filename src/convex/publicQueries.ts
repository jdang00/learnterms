import { query } from './_generated/server';
import { v } from 'convex/values';
import { publishedQuestionCount } from './moduleStats';

/**
 * Public (no-auth) query for module metadata.
 * Used by OG image generation and social media crawlers.
 */
export const getModuleMetadata = query({
	args: { id: v.id('module') },
	handler: async (ctx, args) => {
		const module = await ctx.db.get(args.id);

		if (!module || module.status !== 'published') {
			return null;
		}

		const classDoc = await ctx.db.get(module.classId);

		return {
			title: module.title,
			emoji: module.emoji ?? null,
			description: module.description,
			questionCount: publishedQuestionCount(module),
			className: classDoc?.name ?? null,
			classCode: classDoc?.code ?? null
		};
	}
});

/**
 * Public health probe for status.learnterms.com. It returns no content: only whether a
 * database read worked. The caller passes the current time so the result is never cached.
 */
export const ping = query({
	args: { at: v.number() },
	handler: async (ctx, args) => {
		const row = await ctx.db.query('school').first();
		return { ok: row !== null, at: args.at };
	}
});
