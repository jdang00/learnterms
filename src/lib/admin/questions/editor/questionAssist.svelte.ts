import type { ConvexClient } from 'convex/browser';
import { Selection } from '@tiptap/pm/state';
import type { Editor } from 'svelte-tiptap';
import { api } from '../../../../convex/_generated/api.js';
import type { Doc, Id } from '../../../../convex/_generated/dataModel';
import { QUESTION_TYPES } from '#lib/types.js';
import { getRationalePlainText } from '#lib/utils/rationale.js';
import { plainTextToHtml } from '#lib/utils/questionAuthoring.js';
import { ConvexError } from 'convex/values';
import { getErrorText } from '#lib/utils/errorHandling.js';
import { MAX_SOURCE_DOCUMENTS, type CitedSource } from '#lib/utils/questionSources.js';
import type { EditorOption, QuestionEditorState } from './questionEditor.svelte';

type AssistResult = NonNullable<Doc<'questionAssistRuns'>['result']>;
type Snapshot = {
	options: EditorOption[];
	correctAnswers: string[];
	rationale: string;
	sources: CitedSource[];
	sourcesTouched: boolean;
};

/** Documents a draft cites; older runs stored one. */
export function draftSources(result: AssistResult) {
	return result.sources ?? (result.source ? [result.source] : []);
}

const ASSIST_TYPES: string[] = [
	QUESTION_TYPES.MULTIPLE_CHOICE,
	QUESTION_TYPES.TRUE_FALSE,
	QUESTION_TYPES.FILL_IN_THE_BLANK,
	QUESTION_TYPES.MATCHING
];

/** What the AI is told is correct, and what the curator already wrote as wrong, per type. */
function assistAnswers(form: QuestionEditorState) {
	if (form.questionType === QUESTION_TYPES.FILL_IN_THE_BLANK)
		return { correct: form.fitbAnswers.map((row) => row.value.trim()).filter(Boolean), wrong: [] };
	if (form.questionType === QUESTION_TYPES.MATCHING)
		return {
			correct: form.matchingRows
				.filter((row) => row.prompt?.trim() && row.answer?.trim())
				.map((row) => `${row.prompt!.trim()} → ${row.answer!.trim()}`),
			wrong: form.matchingRows
				.filter((row) => !row.prompt?.trim() && row.answer?.trim())
				.map((row) => row.answer!.trim())
		};
	return {
		correct: form.correctAnswers.map((index) => form.options[Number(index)]?.text.trim() ?? ''),
		wrong: form.options
			.filter((option, index) => !form.correctAnswers.includes(String(index)))
			.map((option) => option.text.trim())
			.filter(Boolean)
	};
}

/** Wrong options to ask for: every empty slot, and enough to reach four options. */
export function distractorsNeeded(options: EditorOption[], correctAnswers: string[]) {
	const filled = options.filter((option) => option.text.trim()).length;
	const empty = options.filter(
		(option, index) => !option.text.trim() && !correctAnswers.includes(String(index))
	).length;
	return Math.min(20, Math.max(empty, 4 - filled, 0));
}

function assistErrorText(error: unknown) {
	if (error instanceof ConvexError && (error.data as { kind?: string })?.kind === 'RateLimited')
		return 'Too many AI drafts in a row. Try again in a few minutes.';
	const message = getErrorText(error)
		.replace(/^.*Uncaught Error:\s*/s, '')
		.split('\n')[0]
		.trim();
	return message || 'AI assist failed. Try again.';
}

/** Puts new wrong options into empty slots first, then adds rows for the rest. */
export function fillDistractors(
	options: EditorOption[],
	correctAnswers: string[],
	distractors: string[]
): EditorOption[] {
	const queue = [...distractors];
	const next = options.map((option, index) =>
		!option.text.trim() && !correctAnswers.includes(String(index)) && queue.length
			? { ...option, text: queue.shift()! }
			: option
	);
	return [...next, ...queue.map((text) => ({ text }))];
}

/** Adds text to the end of the rationale: the first paragraph continues the last line. */
function appendToRationale(editor: Editor, addition: string) {
	const [first, ...rest] = addition.split(/\n\s*\n/).map((part) => part.trim());
	const existing = editor.getText().replace(/\s+$/, '');
	const joiner = existing && first && !/^[,.;:)!?]/.test(first) ? ' ' : '';
	const end = () => Selection.atEnd(editor.state.doc).from;
	if (first) editor.commands.insertContentAt(end(), `${joiner}${first}`);
	const paragraphs = plainTextToHtml(rest.join('\n'));
	if (paragraphs) editor.commands.insertContentAt(editor.state.doc.content.size, paragraphs);
}

/** AI assist for one editor: starts a run, applies its draft once, and can undo it. */
export class QuestionAssist {
	runId = $state<Id<'questionAssistRuns'> | null>(null);
	starting = $state(false);
	error = $state<string | null>(null);
	appliedRunId = $state<Id<'questionAssistRuns'> | null>(null);
	undo = $state.raw<Snapshot | null>(null);

	constructor(
		private readonly client: ConvexClient,
		private readonly form: QuestionEditorState,
		private readonly rationaleEditor: () => Editor | undefined
	) {}

	supported = $derived.by(() => ASSIST_TYPES.includes(this.form.questionType));

	/** Why the button is disabled, or null when it can run. */
	blocker = $derived.by(() => {
		const form = this.form;
		if (!form.stemText.trim()) return 'Write the stem first';
		const { correct } = assistAnswers(form);
		if (form.questionType === QUESTION_TYPES.FILL_IN_THE_BLANK)
			return correct.length ? null : 'Add the answer first';
		if (form.questionType === QUESTION_TYPES.MATCHING)
			return correct.length ? null : 'Add a matching pair first';
		if (correct.length === 0) return 'Mark the correct answer first';
		if (correct.some((text) => !text)) return 'Type the correct answer first';
		return null;
	});

	busy = $derived(this.starting || (this.runId !== null && this.appliedRunId !== this.runId));

	async start(moduleId: string) {
		if (this.blocker || this.busy) return;
		const form = this.form;
		const { correct, wrong } = assistAnswers(form);
		this.error = null;
		this.starting = true;
		try {
			this.runId = await this.client.mutation(api.questionAssist.runs.startQuestionAssist, {
				moduleId: moduleId as Id<'module'>,
				questionType: form.questionType as 'multiple_choice',
				stem: form.stemText.trim(),
				correct,
				wrong,
				distractorCount:
					form.questionType === QUESTION_TYPES.MULTIPLE_CHOICE
						? distractorsNeeded(form.options, form.correctAnswers)
						: 0,
				rationale: getRationalePlainText(form.questionRationale),
				sourceDocumentIds: form.questionSources
					.slice(0, MAX_SOURCE_DOCUMENTS)
					.map((source) => source.sourceDocumentId)
			});
		} catch (error) {
			this.error = assistErrorText(error);
		} finally {
			this.starting = false;
		}
	}

	/** Called with each run update; fills the form the first time a draft arrives. */
	apply(runId: Id<'questionAssistRuns'>, result: AssistResult) {
		if (this.appliedRunId === runId || this.runId !== runId) return;
		this.appliedRunId = runId;
		const form = this.form;
		const editor = this.rationaleEditor();
		this.undo = {
			options: form.options.map((option) => ({ ...option })),
			correctAnswers: [...form.correctAnswers],
			rationale: form.questionRationale,
			sources: form.questionSources,
			sourcesTouched: form.sourcesTouched
		};
		if (result.distractors.length && form.questionType === QUESTION_TYPES.MULTIPLE_CHOICE)
			form.options = fillDistractors(form.options, form.correctAnswers, result.distractors);
		if (editor && result.rationale.trim()) {
			if (result.rationaleMode === 'append') appendToRationale(editor, result.rationale);
			else if (result.rationaleMode === 'replace')
				editor.commands.setContent(plainTextToHtml(result.rationale));
			form.rationaleUpdated(editor.getHTML());
		}
		// Documents the curator cites keep their pages; the draft adds the ones they don't cite yet.
		const cited = form.questionSources.map((source) => source.sourceDocumentId);
		const added = draftSources(result)
			.filter((source) => !cited.includes(source.sourceDocumentId))
			.map((source) => ({ ...source, sourceCitations: [] }));
		const room = MAX_SOURCE_DOCUMENTS - form.questionSources.length;
		if (added.length && room > 0)
			form.setSources([...form.questionSources, ...added.slice(0, room)]);
		form.touch();
	}

	revert() {
		const snapshot = this.undo;
		if (!snapshot) return;
		const form = this.form;
		form.options = snapshot.options;
		form.correctAnswers = snapshot.correctAnswers;
		form.questionSources = snapshot.sources;
		form.sourcesTouched = snapshot.sourcesTouched;
		const editor = this.rationaleEditor();
		if (editor) {
			editor.commands.setContent(snapshot.rationale);
			form.rationaleUpdated(editor.getHTML());
		}
		form.touch();
		this.dismiss();
	}

	dismiss() {
		this.runId = null;
		this.appliedRunId = null;
		this.undo = null;
		this.error = null;
	}

	failed(message: string) {
		this.error = message;
		this.runId = null;
	}
}
