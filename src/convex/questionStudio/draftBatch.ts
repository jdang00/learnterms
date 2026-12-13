import { STAGE_MODELS, type ClaudeModel } from '../aiModels';
import { authorSection } from './sectionAuthor';
import { authorBatch } from './author';
import {
	evidenceForObjective,
	selectDuplicateContext,
	type QualityCaller,
	type QualitySlot
} from './quality';
import type { GenerationPlan, StoredMarkdownPage } from './shared';
import { formatExemplar, type ExemplarSource } from './exemplars';

export async function draftBatch(
	input: {
		allocations: GenerationPlan['topicAllocations'];
		pages: StoredMarkdownPage[];
		supportPages?: number[];
		noteFile: string;
		focus?: string;
		avoid: string[];
		reserved: string[];
		examples?: ExemplarSource;
		model?: ClaudeModel;
		sectionAuthor?: boolean;
	},
	call: QualityCaller
) {
	const slots: QualitySlot[] = input.allocations.map((a) => ({
		slotId: a.topicId,
		topicId: a.topicId,
		topicTitle: a.topicTitle,
		objective: a.notes,
		section: a.section,
		questionType: a.questionType!,
		focusPreference: [
			input.focus,
			a.rewriteAdvice &&
				'A previous attempt failed. Correct the following issue using the passages, or abstain. ' +
					a.rewriteAdvice
		]
			.filter(Boolean)
			.join(' '),
		evidence: evidenceForObjective(
			input.pages,
			a.sourcePages,
			a.notes,
			input.noteFile,
			a.section ? 16000 : 6800
		)
	}));
	const examples = input.examples;
	if (examples && !slots[0]?.section) {
		const found = await Promise.all(
			slots.map((slot) =>
				examples({
					questionType: slot.questionType,
					objective: slot.objective,
					context: slot.evidence[0]?.text.slice(0, 600),
					limit: 3
				})
			)
		);
		const seen = new Set<string>();
		slots.forEach((slot, i) => {
			const exemplar = found[i].find((e) => !seen.has(e.id));
			if (exemplar) {
				seen.add(exemplar.id);
				slot.examples = [formatExemplar(exemplar)];
			}
		});
	}
	// The full assignment inventory is checked transactionally. Only send close matches
	// to the writer when several runs are in flight.
	const reserved =
		input.reserved.length > 20
			? selectDuplicateContext(
					slots,
					input.reserved.map((stem) => ({ stem }))
				).existing
			: input.reserved;
	const avoid = selectDuplicateContext(
		slots,
		input.avoid.map((stem) => ({ stem })),
		reserved
	);
	if (input.sectionAuthor) return authorSection(slots, call, avoid);
	return authorBatch(slots, call, avoid, {
		writer: input.model,
		reviewer: slots[0]?.questionType === 'criticalThinking' ? STAGE_MODELS.review : undefined,
		support: input.supportPages
			? input.pages.filter((p) => input.supportPages?.includes(p.pageNumber))
			: undefined,
		effort: slots[0]?.questionType === 'learn' ? 'low' : 'medium'
	});
}
