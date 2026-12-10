import type { ConvexClient } from 'convex/browser';
import type { FunctionReturnType } from 'convex/server';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import { getErrorText } from '#lib/utils/errorHandling.js';
import { toPrintItem } from './questions.js';
import { versionItems, versionLabel } from './versions.js';
import { printFileName, type PrintMode, type PrintSettings } from './settings.js';

export type PrintDocumentData = FunctionReturnType<typeof api.print.documents.get>;

type Change = { title?: string; settings?: PrintSettings; questionIds?: Id<'question'>[] };

/** Local edits to one print document, saved in the background. */
export class PrintStudioState {
	title = $state('');
	settings = $state<PrintSettings>() as PrintSettings;
	questionIds = $state<Id<'question'>[]>([]);
	mode = $state<PrintMode>('test');
	/** 0 is version A, the saved order. */
	version = $state(0);
	pageCount = $state(0);
	saveError = $state<string | null>(null);
	saving = $state(false);

	#documentId: Id<'printDocuments'>;
	#source: () => PrintDocumentData | null | undefined;
	#client: ConvexClient;
	#timer: ReturnType<typeof setTimeout> | undefined;
	#pending: Change = {};

	constructor(
		initial: PrintDocumentData,
		source: () => PrintDocumentData | null | undefined,
		client: ConvexClient
	) {
		this.#documentId = initial._id;
		this.#source = source;
		this.#client = client;
		this.title = initial.title;
		this.settings = { ...initial.settings };
		// Ids the server dropped (deleted questions) stay out of the order.
		this.questionIds = initial.questions.map((question) => question._id);
	}

	get data() {
		return this.#source() ?? null;
	}

	/** Questions in the saved order. */
	baseItems = $derived.by(() => {
		const byId = Object.fromEntries(
			(this.data?.questions ?? []).map((question) => [question._id, question])
		);
		return this.questionIds
			.map((id) => byId[id])
			.filter((question) => question !== undefined)
			.map(toPrintItem);
	});

	versionCount = $derived(this.settings.versions ?? 1);

	/** The version being shown; study guides always use the saved order. */
	activeVersion = $derived(
		this.mode === 'study' ? 0 : Math.min(this.version, this.versionCount - 1)
	);

	/** Questions as the current version prints them. */
	items = $derived.by(() =>
		versionItems(
			this.baseItems,
			this.activeVersion,
			this.#documentId,
			this.settings.shuffleChoices ?? true
		)
	);

	/** "B" when there are several versions, otherwise null. */
	versionName = $derived(
		this.versionCount > 1 && this.mode !== 'study' ? versionLabel(this.activeVersion) : null
	);

	setSetting<K extends keyof PrintSettings>(key: K, value: PrintSettings[K]) {
		this.settings[key] = value;
		this.#queue({ settings: $state.snapshot(this.settings) });
	}

	setTitle(value: string) {
		this.title = value;
		this.#queue({ title: value });
	}

	removeQuestion(id: string) {
		this.questionIds = this.questionIds.filter((questionId) => questionId !== id);
		this.#queue({ questionIds: [...this.questionIds] });
	}

	moveQuestion(id: string, offset: -1 | 1) {
		const from = this.questionIds.indexOf(id as Id<'question'>);
		const to = from + offset;
		if (from < 0 || to < 0 || to >= this.questionIds.length) return;
		const next = [...this.questionIds];
		[next[from], next[to]] = [next[to], next[from]];
		this.questionIds = next;
		this.#queue({ questionIds: next });
	}

	#queue(change: Change) {
		this.#pending = { ...this.#pending, ...change };
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => void this.flush(), 500);
	}

	async flush() {
		clearTimeout(this.#timer);
		const change = this.#pending;
		if (!Object.keys(change).length) return;
		this.#pending = {};
		this.saving = true;
		try {
			await this.#client.mutation(api.print.documents.update, {
				documentId: this.#documentId,
				...change
			});
			this.saveError = null;
		} catch (error) {
			this.#pending = { ...change, ...this.#pending };
			this.saveError = getErrorText(error);
		} finally {
			this.saving = false;
		}
	}

	async print() {
		if (!this.pageCount) return;
		await this.flush();
		const previous = document.title;
		// Browsers name the saved PDF after the page title.
		document.title = printFileName(this.title, this.mode, this.versionName);
		window.addEventListener('afterprint', () => (document.title = previous), { once: true });
		window.print();
		void this.#client
			.mutation(api.print.documents.markPrinted, { documentId: this.#documentId })
			.catch(() => {});
	}
}
