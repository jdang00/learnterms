import type { Id } from '../../../convex/_generated/dataModel';

export type SourceFilter = 'all' | 'flagged' | 'incomplete';
export type QuestionTypeKey = 'multiple_choice' | 'fill_in_the_blank' | 'matching';

/** `word` is how each choice reads inside the sentence. */
export const SOURCES: { value: SourceFilter; label: string; word: string }[] = [
	{ value: 'all', label: 'All questions', word: 'random' },
	{ value: 'flagged', label: 'Flagged', word: 'flagged' },
	{ value: 'incomplete', label: 'Not done yet', word: 'new' }
];

export const QUESTION_TYPES: { value: QuestionTypeKey; label: string; word: string }[] = [
	{ value: 'multiple_choice', label: 'Multiple choice', word: 'multiple choice' },
	{ value: 'fill_in_the_blank', label: 'Fill in the blank', word: 'fill-in' },
	{ value: 'matching', label: 'Matching', word: 'matching' }
];

export const COUNT_PRESETS = [10, 25, 50];
export const MINUTE_PRESETS = [10, 15, 20, 30, 45, 60, 90];
export const PASS_PRESETS = [50, 60, 70, 75, 80, 90];

export type BuilderTag = { _id: Id<'tags'>; name: string; color?: string };

export type BuilderModule = {
	_id: Id<'module'>;
	title: string;
	emoji?: string;
	questionCount: number;
	tags: BuilderTag[];
	progress?: { interacted: number; flagged: number };
};

export type BuilderTagCollection = BuilderTag & { moduleIds: Id<'module'>[] };

export type PoolSummary = {
	totalEligible: number;
	byType: { questionType: string; count: number }[];
	bySource?: Record<SourceFilter, number>;
};

export type BuilderInput = {
	modules: BuilderModule[];
	tagCollections: BuilderTagCollection[];
	maxQuestions: number;
};

export type AttemptConfig = {
	moduleIds: Id<'module'>[];
	questionCountRequested: number;
	sourceFilter: SourceFilter;
	questionTypes?: string[];
	shuffleQuestions: boolean;
	shuffleOptions: boolean;
	timeLimitSec?: number;
	passThresholdPct: number;
};

export function safeTagColor(value?: string): string | null {
	if (!value) return null;
	const trimmed = value.trim();
	const isHex = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(trimmed);
	const isRgbLike = /^(?:rgb|hsl)a?\([\d\s.,%+-]+\)$/i.test(trimmed);
	return isHex || isRgbLike ? trimmed : null;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const isQuestionType = (value: string): value is QuestionTypeKey =>
	QUESTION_TYPES.some((type) => type.value === value);

/** Everything a practice test is built from, plus how the sentence reads it back. */
export class TestBuilderState {
	#input: () => BuilderInput;

	selectedModuleIds = $state<Id<'module'>[]>([]);
	source = $state<SourceFilter>('all');
	count = $state(25);
	types = $state<QuestionTypeKey[]>(QUESTION_TYPES.map((type) => type.value));
	shuffleQuestions = $state(true);
	shuffleOptions = $state(true);
	timed = $state(true);
	minutes = $state(20);
	pass = $state(70);

	constructor(input: () => BuilderInput) {
		this.#input = input;
	}

	get modules() {
		return this.#input().modules;
	}

	get tagCollections() {
		// Tags whose modules aren't all in this class still select what is here.
		const present = this.modules.map((module) => module._id);
		return this.#input()
			.tagCollections.map((tag) => ({
				...tag,
				moduleIds: tag.moduleIds.filter((id) => present.includes(id))
			}))
			.filter((tag) => tag.moduleIds.length > 0);
	}

	get maxQuestions() {
		return this.#input().maxQuestions;
	}

	isSelected(moduleId: Id<'module'>) {
		return this.selectedModuleIds.includes(moduleId);
	}

	isTagActive(tagId: Id<'tags'>) {
		const tag = this.tagCollections.find((t) => t._id === tagId);
		return Boolean(tag && tag.moduleIds.every((id) => this.isSelected(id)));
	}

	get allSelected() {
		return this.modules.length > 0 && this.modules.every((m) => this.isSelected(m._id));
	}

	toggleModule(moduleId: Id<'module'>) {
		this.selectedModuleIds = this.isSelected(moduleId)
			? this.selectedModuleIds.filter((id) => id !== moduleId)
			: [...this.selectedModuleIds, moduleId];
	}

	/** Adds the tag's modules, or removes the ones no other active tag still claims. */
	toggleTag(tagId: Id<'tags'>) {
		const tag = this.tagCollections.find((t) => t._id === tagId);
		if (!tag) return;
		if (!this.isTagActive(tagId)) {
			const added = tag.moduleIds.filter((id) => !this.isSelected(id));
			this.selectedModuleIds = [...this.selectedModuleIds, ...added];
			return;
		}
		const kept = this.tagCollections
			.filter((t) => t._id !== tagId && this.isTagActive(t._id))
			.flatMap((t) => t.moduleIds);
		this.selectedModuleIds = this.selectedModuleIds.filter(
			(id) => kept.includes(id) || !tag.moduleIds.includes(id)
		);
	}

	selectAll() {
		this.selectedModuleIds = this.modules.map((module) => module._id);
	}

	clearModules() {
		this.selectedModuleIds = [];
	}

	toggleType(type: QuestionTypeKey) {
		if (!this.types.includes(type)) {
			this.types = [...this.types, type];
		} else if (this.types.length > 1) {
			this.types = this.types.filter((t) => t !== type);
		}
	}

	setCount(value: number) {
		this.count = clamp(Math.round(value), 1, this.maxQuestions);
	}

	setMinutes(value: number) {
		this.timed = true;
		this.minutes = clamp(Math.round(value), 5, 240);
	}

	setPass(value: number) {
		this.pass = clamp(Math.round(value), 0, 100);
	}

	/** Loads a past test's settings so it can be taken again. */
	applyAttempt(config: AttemptConfig) {
		const present = this.modules.map((module) => module._id);
		this.selectedModuleIds = config.moduleIds.filter((id) => present.includes(id));
		this.source = config.sourceFilter;
		this.count = clamp(config.questionCountRequested, 1, this.maxQuestions);
		const types = (config.questionTypes ?? []).filter(isQuestionType);
		this.types = types.length > 0 ? types : QUESTION_TYPES.map((type) => type.value);
		this.shuffleQuestions = config.shuffleQuestions;
		this.shuffleOptions = config.shuffleOptions;
		this.timed = config.timeLimitSec !== undefined;
		if (config.timeLimitSec !== undefined) this.minutes = Math.round(config.timeLimitSec / 60);
		this.pass = config.passThresholdPct;
	}

	/** How the module choice reads: a tag name when it matches one exactly. */
	describeModules(moduleIds: readonly Id<'module'>[] = this.selectedModuleIds): {
		text: string;
		tag: BuilderTagCollection | null;
	} {
		const ids = this.modules.map((m) => m._id).filter((id) => moduleIds.includes(id));
		if (ids.length === 0) return { text: 'no modules', tag: null };
		if (this.modules.length > 1 && ids.length === this.modules.length) {
			return { text: 'every module', tag: null };
		}
		const tag = this.tagCollections.find(
			(t) => t.moduleIds.length === ids.length && t.moduleIds.every((id) => ids.includes(id))
		);
		if (tag) return { text: tag.name, tag };
		if (ids.length === 1) {
			const only = this.modules.find((m) => m._id === ids[0]);
			if (only) return { text: only.title, tag: null };
		}
		return { text: `${ids.length} modules`, tag: null };
	}

	get sourceWord() {
		return SOURCES.find((s) => s.value === this.source)?.word ?? 'any';
	}

	get typesWord() {
		if (this.types.length === QUESTION_TYPES.length) return 'all formats';
		const words = QUESTION_TYPES.filter((t) => this.types.includes(t.value)).map((t) => t.word);
		return `${words.join(' + ')} only`;
	}

	get shuffleWord() {
		if (this.shuffleQuestions && this.shuffleOptions) return 'shuffled';
		if (this.shuffleQuestions) return 'questions shuffled';
		if (this.shuffleOptions) return 'choices shuffled';
		return 'in order';
	}

	/** The pool can be smaller than the ask; the test takes what exists, up to the cap. */
	pool(summary: PoolSummary | undefined) {
		const eligible = this.selectedModuleIds.length > 0 ? (summary?.totalEligible ?? 0) : 0;
		const cap = Math.min(eligible, this.maxQuestions);
		const effective = eligible > 0 ? clamp(this.count, 1, cap) : 0;
		return { eligible, effective, capped: eligible > 0 && this.count > cap };
	}

	mutationArgs(effectiveCount: number) {
		return {
			moduleIds: this.selectedModuleIds,
			questionCount: effectiveCount,
			sourceFilter: this.source,
			questionTypes: this.types,
			shuffleQuestions: this.shuffleQuestions,
			shuffleOptions: this.shuffleOptions,
			timeLimitSec: this.timed ? Math.max(1, this.minutes) * 60 : undefined,
			passThresholdPct: this.pass
		};
	}
}
