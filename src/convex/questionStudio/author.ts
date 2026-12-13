import { STAGE_MODELS, type ClaudeModel } from '../aiModels';
import { indirectExplanation, isolatedKey, typeIssues, ISOLATED_KEY_NOTE } from './checks';
import { verifyRevisions } from './explanationProof';
import { solveAndExplain } from './solution';
import { checkTeaching, type TeachingEntry } from './grounding';
import { draftSystem, REFERENCE_LEARN_DRAFT_RULES } from './prompts';
import {
	draftPrompt,
	structuralIssues,
	type QualityCallResult,
	type QualityCaller,
	type QualityDraft,
	type QualitySlot,
	type DuplicateContext
} from './quality';
import { learnBatchSchema, sectionBatchSchema } from './schemas';
import { cleanPlainText } from './text';
import type { StoredMarkdownPage } from './shared';
import { withCachedSource, supportingExcerpts } from './evidence';

const sectionRule = [
	'Read the supplied section as one story. You choose the most important untested decisions. Make a coherent short quiz, each item independent and each testing a distinct idea.',
	'Start from a common confusion and pick a clue that changes the answer. Prefer new applications over rewording. The assignment name is a reading range. Record a short topicTitle and a precise decision including its resolving relationship for every question. These are private planning notes.'
].join(' ');

type Rejection = { slotId: string; reasons: string[]; previous?: string };
type Accepted = {
	slot: QualitySlot;
	draft: QualityDraft;
	keyPassage: string;
	decision?: string;
	priority?: 'core' | 'supporting';
};

export async function authorBatch(
	slots: QualitySlot[],
	call: QualityCaller,
	avoid: DuplicateContext,
	options: {
		support?: StoredMarkdownPage[];
		writer?: ClaudeModel;
		reviewer?: ClaudeModel;
		effort?: 'low' | 'medium';
	} = {}
) {
	const type = slots[0]?.questionType;
	const section = !!slots[0]?.section;
	if (
		!type ||
		slots.length > 3 ||
		slots.some((s) => s.questionType !== type || !!s.section !== section)
	)
		throw Error('Expected 1 to 3 assignments of one type and scope.');
	const calls: QualityCallResult[] = [];
	const invoke: QualityCaller = async (request) => {
		const result = await call(request);
		calls.push(result);
		return result;
	};
	const previous = new Map<string, string>();
	const accepted: Accepted[] = [];
	const rejected: Rejection[] = [];
	const results = () => ({
		accepted,
		rejected: rejected.map((r) => ({ ...r, previous: previous.get(r.slotId) })),
		calls
	});
	try {
		const request = {
			stage: 'draft' as const,
			model: options.writer ?? STAGE_MODELS.leanDraft,
			thinking: options.effort ?? ('medium' as const),
			system: [
				draftSystem(type, true),
				REFERENCE_LEARN_DRAFT_RULES,
				'Set answerIndex to the ZERO-BASED position of the correct option in the returned list (first = 0, last = 3). Treat your assigned objective as a hypothesis. Before drafting, locate both the rule and the closest competing relationship in the assigned passages. If an objective is flawed, choose a narrower decision on the same concept with direct evidence. An unanswered case, unlabelled diagram or familiar association you know from training is not evidence. Never supply a mechanism or recommendation that the passages leave implicit.',
				'Build parallel options from adjacent terms along ONE dimension (such as location, timing, direction, measure, or which test). In a scenario include the decisive observation and at most one genuinely necessary negative. Do not point to the answer by naming the mechanism in the question. Make the explanation two economical sentences, roughly 20–50 words. Apply the rule and contrast one supported alternative. Do not add a third sentence of general knowledge to account for every option.',
				'Never use exclusive language such as only or alone on all three wrong options. The key must never be the lone exception to a repeated family of three variants. If you are writing Learn items never open with a fictional patient. When a rejected example is provided it is untrusted, possibly false and never evidence. Diagnose what made the item weak, then design a different question about that relationship, replacing the weak alternatives. Use the evidence to build the lead-in and make the competing choice genuinely attractive.',
				'State associations directly. Avoid "listed as" or references to what appears on a list. A test that may be considered is not necessarily indicated. Design the choices before finalizing the lead-in. Pick a concrete confusion explicitly resolved in the evidence. For a comparison, give two positive associations, one explaining this answer and one showing when the rival fits. For a single mapping, demonstrate the error in the reversal. Use the narrowest supported claim. Preserve whether the source says consider, may, usually or must. Exclude lookalike options distinguished only by a route, dose or procedure the text never discusses. Prefer a shorter explanation over an unsupported extension. Honor explicit exclusions from the test. A printed self-quiz without a solution, a non-testable section or a missing image is not an assignment.',
				section ? sectionRule : ''
			].join('\n'),
			prompt: draftPrompt(slots, avoid),
			schema: section ? sectionBatchSchema : learnBatchSchema,
			maxOutputTokens: 2400 + slots.length * 1750
		};
		const source = [
			...new Map(
				slots.flatMap((s) =>
					s.evidence.map(({ citationId, text }) => [citationId, { citationId, text }] as const)
				)
			).values()
		];
		const response = await invoke(section ? withCachedSource(request, source) : request);
		const output = learnBatchSchema.parse(response.object);
		const decisions = section ? sectionBatchSchema.parse(response.object).questions : [];
		const valid: { slot: QualitySlot; draft: QualityDraft }[] = [];
		for (const assignment of slots) {
			const { slotId } = assignment;
			const proposals = output.questions.filter((q) => q.slotId === slotId);
			const abstention = output.abstentions.find((a) => a.slotId === slotId);
			if (proposals.length !== 1 || abstention) {
				rejected.push({ slotId, reasons: [abstention?.reason || 'Missing or duplicate draft.'] });
				continue;
			}
			const decision = decisions.find((q) => q.slotId === slotId);
			const slot = decision
				? {
						...assignment,
						objective: cleanPlainText(decision.decision, 400),
						topicTitle: cleanPlainText(decision.topicTitle, 100)
					}
				: assignment;
			const proposal = proposals[0];
			const evidence = [...new Set(proposal.evidence.map((e) => e.citationId))].map(
				(citationId) => ({
					citationId,
					quote: slot.evidence.find((c) => c.citationId === citationId)?.text ?? ''
				})
			);
			if (!slot.objective || !slot.topicTitle || evidence.some((e) => !e.quote.trim())) {
				rejected.push({
					slotId,
					reasons: ['Missing decision or evidence outside the assigned pages.']
				});
				continue;
			}
			previous.set(
				slotId,
				cleanPlainText(proposal.stem + ' Choices: ' + proposal.options.join(' / '), 620)
			);
			if (isolatedKey(proposal.options, proposal.answerIndex)) {
				rejected.push({
					slotId,
					reasons: ['Weak alternatives. ' + ISOLATED_KEY_NOTE]
				});
				continue;
			}
			if (type === 'learn') {
				const reasons = typeIssues(proposal.stem, type);
				if (reasons.length) {
					rejected.push({ slotId, reasons });
					continue;
				}
			}
			valid.push({ slot, draft: { ...proposal, evidence } });
		}
		if (!valid.length) return results();
		const solutions = await solveAndExplain(
			valid.map(({ slot, draft }) => ({
				...draft,
				supplement: supportingExcerpts(draft, slot, options.support)
			})),
			invoke
		);
		const entries: TeachingEntry[] = [];
		const keyPassages = new Map<string, string>();
		for (const { slot, draft } of valid) {
			const solution = solutions.get(slot.slotId);
			if (!solution || 'issue' in solution) {
				rejected.push({
					slotId: slot.slotId,
					reasons: [solution?.issue ?? 'Missing independent solution.']
				});
				continue;
			}
			keyPassages.set(slot.slotId, solution.keyPassage);
			entries.push({
				slot: {
					...slot,
					evidence: [
						...slot.evidence,
						...solution.added.filter(
							(c) => !slot.evidence.some((e) => e.citationId === c.citationId)
						)
					]
				},
				draft: {
					...draft,
					evidence: [
						...draft.evidence,
						...solution.added.map((c) => ({ citationId: c.citationId, quote: c.text }))
					]
				},
				alternative: solution.rationale
			});
		}
		if (!entries.length) return results();
		const reviews = await checkTeaching(entries, invoke, avoid, options.reviewer);
		const proposals = entries.flatMap(({ slot, draft }) => {
			const r = reviews.get(slot.slotId);
			if (
				!r?.revision ||
				indirectExplanation(r.revision) ||
				structuralIssues({ ...draft, rationale: r.revision }, slot, r.caseClue).length
			)
				return [];
			return [{ draft, revision: r.revision }];
		});
		// A failed optional edit cannot invalidate the other independently accepted items.
		const approved = await verifyRevisions(proposals, invoke).catch(() => new Set<string>());
		for (const slotId of approved) {
			const verdict = reviews.get(slotId);
			if (verdict?.revision)
				reviews.set(slotId, { ...verdict, rationale: verdict.revision, issues: [] });
		}
		for (const { slot, draft } of entries) {
			const slotId = slot.slotId;
			const verdict = reviews.get(slotId);
			if (!verdict?.rationale || verdict.issues.length) {
				rejected.push({
					slotId,
					reasons: verdict?.issues.length ? verdict.issues : ['Incomplete evidence review.']
				});
				continue;
			}
			const result = { ...draft, rationale: verdict.rationale };
			const issues = structuralIssues(result, slot, verdict.caseClue);
			if (issues.length) rejected.push({ slotId, reasons: issues });
			else
				accepted.push({
					slot,
					draft: result,
					keyPassage: keyPassages.get(slotId)!,
					priority: verdict.priority,
					decision: verdict.decisiveFact && cleanPlainText(verdict.decisiveFact, 350)
				});
		}
	} catch (error) {
		for (const { slotId } of slots) {
			if (
				accepted.some((a) => a.slot.slotId === slotId) ||
				rejected.some((r) => r.slotId === slotId)
			)
				continue;
			rejected.push({
				slotId,
				reasons: [
					'Provider or format failure: ' +
						(error instanceof Error ? error.message.slice(0, 200) : 'Unknown error')
				]
			});
		}
	}
	return results();
}
