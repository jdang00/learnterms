import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx } from '../_generated/server';
import { cleanPlainText } from '../questionStudio/text';

type Question = Doc<'question'>;

function decision(ctx: MutationCtx, id: Id<'question'>) {
	return ctx.db
		.query('questionDecisions')
		.withIndex('by_question', (q) => q.eq('questionId', id))
		.unique();
}

/** Plain text for duplicate comparisons only. Never infer a page citation from similarity. */
export function decisionFields(q: Question) {
	const selected = new Map(q.options.map((o) => [o.id, o.text]));
	const answer = q.correctAnswers.map((id) => selected.get(id) ?? id).join(' / ');
	const stem = cleanPlainText(q.stem, q.stem.length);
	const objective = q.metadata.generation?.objective;
	return {
		questionId: q._id,
		moduleId: q.moduleId,
		status: q.status,
		stem: stem.length <= 640 ? stem : stem.slice(0, 300) + ' … ' + stem.slice(-330),
		answer: cleanPlainText(answer, 260),
		rationale: cleanPlainText(q.rationale ?? q.explanation ?? '', 480),
		...(objective ? { objective: cleanPlainText(objective, 240) } : {})
	};
}

export async function dropDecision(ctx: MutationCtx, id: Id<'question'>) {
	const row = await decision(ctx, id);
	if (row) await ctx.db.delete(row._id);
}

export async function syncDecision(ctx: MutationCtx, input: Question | Id<'question'>) {
	const q = typeof input === 'string' ? await ctx.db.get(input) : input;
	if (!q) throw Error('Question missing while updating course coverage.');
	const current = await decision(ctx, q._id);
	if (q.deletedAt || q.status === 'archived') {
		if (current) await ctx.db.delete(current._id);
		return !!current;
	}
	const next = decisionFields(q);
	if (!current) await ctx.db.insert('questionDecisions', next);
	else if (
		current.moduleId !== next.moduleId ||
		current.answer !== next.answer ||
		current.stem !== next.stem ||
		current.rationale !== next.rationale ||
		current.objective !== next.objective ||
		current.status !== next.status
	)
		await ctx.db.replace(current._id, next);
	else return false;
	return true;
}
