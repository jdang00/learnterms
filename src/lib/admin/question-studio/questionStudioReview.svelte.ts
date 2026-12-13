import { ConvexError } from 'convex/values';
import { reviewFlags } from '../../../convex/questionStudio/checks';
import { SvelteSet } from 'svelte/reactivity';
import { MAX_GENERATED_QUESTIONS } from '../../../convex/questionStudio/questionTypes';
import type { AgentJob, CandidateReview } from './questionStudioRun';
import type { QuestionCounts } from './questionStudioTypes';
import { questionTypes } from './questionStudioTypes';

export class StudioReview {
	selected = $state<Set<number>>(new SvelteSet());
	conflicts = $state<number[]>([]);
	private key = '';
	private ids: string[] = [];
	private blocked = new SvelteSet<number>();

	reset() {
		this.conflicts = [];
		this.key = '';
		this.ids = [];
		this.blocked = new SvelteSet();
		this.selected = new SvelteSet();
	}

	sync(job: AgentJob) {
		const key = 'studio-picks:' + job._id;
		this.blocked = new SvelteSet([
			...(job.savedCandidateIndexes ?? []),
			...(job.skippedCandidateIndexes ?? [])
		]);
		let picks = new SvelteSet([...this.selected].map((i) => this.ids[i]));
		if (key !== this.key) {
			this.key = key;
			try {
				const list: unknown = JSON.parse(sessionStorage.getItem(key) ?? '[]');
				picks = new SvelteSet(Array.isArray(list) ? list.filter((i) => typeof i === 'string') : []);
			} catch {
				picks.clear();
			}
		}
		this.ids = job.candidates.map(
			(c, i) =>
				(job.production ? c.topicId : 'legacy' + i) + ':' + (c.metadata.curatorRevision ?? 0)
		);
		const selected = this.ids.flatMap((id, i) =>
			picks.has(id) && !this.blocked.has(i) ? [i] : []
		);
		if (
			selected.length !== this.selected.size ||
			selected.some((i) => !this.selected.has(i)) ||
			picks.size !== selected.length
		)
			this.set(selected);
	}

	saveError(error: unknown) {
		if (error instanceof ConvexError) {
			const data = error.data;
			if (typeof data === 'string') return data;
			if (data?.code === 'STUDIO_OVERLAP' && Array.isArray(data.indexes)) {
				this.conflicts = [...this.selected]
					.filter((i) => data.indexes.includes(i))
					.sort((a, b) => a - b);
				if (this.conflicts.length) return '';
			}
		}
		return error instanceof Error ? error.message : 'Could not save questions.';
	}

	toggle(index: number) {
		this.set(
			this.selected.has(index)
				? [...this.selected].filter((i) => i !== index)
				: [...this.selected, index]
		);
	}

	set(indexes: number[]) {
		indexes = indexes.filter((i) => this.ids[i] && !this.blocked.has(i));
		this.selected = new SvelteSet(indexes);
		this.conflicts = this.conflicts.filter((i) => this.selected.has(i));
		if (!this.key) return;
		try {
			if (indexes.length)
				sessionStorage.setItem(this.key, JSON.stringify(indexes.map((i) => this.ids[i])));
			else sessionStorage.removeItem(this.key);
		} catch {
			/* Storage may be unavailable in a private window. */
		}
	}
}

/** Closing the phone sheet clears the open index, but the next flag should
 * continue from the same question, even if the run compacted its drafts. */
export class ReviewCursor {
	private last = $state<{ run: string; topic: string }>();

	remember(job: AgentJob | null, index: number | null) {
		if (!job || index === null) return;
		const candidate = job.candidates[index];
		if (candidate) this.last = { run: job._id, topic: candidate.topicId };
	}

	position(job: AgentJob | null, index: number | null, desktop: boolean) {
		if (!job?.candidates.length || index !== null) return index;
		if (desktop) return 0;
		if (this.last?.run !== job._id) return null;
		const previous = job.candidates.findIndex((c) => c.topicId === this.last?.topic);
		return previous < 0 ? null : previous;
	}
}

export function readSavedCounts(saved: unknown): QuestionCounts | null {
	if (!saved || typeof saved !== 'object') return null;
	const raw = saved as Record<string, unknown>;
	const next = { learn: 0, clinical: 0, criticalThinking: 0 };
	for (const type of questionTypes) {
		const value = raw[type];
		if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) return null;
		next[type] = value;
	}
	const total = next.learn + next.clinical + next.criticalThinking;
	return total > 0 && total <= MAX_GENERATED_QUESTIONS ? next : null;
}

export function distribute(current: QuestionCounts, target: number) {
	if (!Number.isFinite(target)) return { ...current };
	target = Math.max(1, Math.min(MAX_GENERATED_QUESTIONS, Math.floor(target)));
	const next = { ...current };
	let total = next.learn + next.clinical + next.criticalThinking;
	while (total !== target) {
		const type = questionTypes.reduce((best, t) => (next[t] > next[best] ? t : best));
		const change = total < target ? 1 : -1;
		next[type] += change;
		total += change;
	}
	return next;
}

export type ReviewDecision = 'keep' | 'skip';
export type SkipDraft = (index: number) => void | Promise<boolean | void>;

/** Keep the list in its original order. A second lap can pick up an earlier undecided item. */
export function nextUndecided(job: AgentJob, selected: ReadonlySet<number>, current: number) {
	const n = job.candidates.length;
	for (let k = 1; k < n; k++) {
		const i = (current + k) % n;
		if (
			!selected.has(i) &&
			!job.savedCandidateIndexes?.includes(i) &&
			!job.skippedCandidateIndexes?.includes(i)
		)
			return i;
	}
	return null;
}

export async function decideAndAdvance(
	job: AgentJob,
	selected: ReadonlySet<number>,
	index: number,
	decision: ReviewDecision,
	toggle: (index: number) => void,
	skip: SkipDraft,
	jump: (index: number) => void
) {
	if (
		job.status !== 'ready' ||
		!job.candidates[index] ||
		selected.has(index) ||
		job.savedCandidateIndexes?.includes(index) ||
		job.skippedCandidateIndexes?.includes(index)
	)
		return;
	const next = nextUndecided(job, selected, index);
	if (decision === 'keep') toggle(index);
	else if ((await skip(index)) === false) return;
	if (next !== null) jump(next);
}

/** A partial editorial check cannot identify which items went unread. Never
 * infer consent to keep an edited or flagged item from a bulk action. */
export function unflaggedPicks(job: AgentJob | null | undefined, reviews: CandidateReview[]) {
	const pass = job?.production?.editorial;
	if (
		!job ||
		job.status !== 'ready' ||
		!pass ||
		(job.overlapCheck && job.overlapCheck !== 'complete') ||
		pass.checked !== job.candidates.length ||
		job.production?.coverageWarning
	)
		return [];
	const flags = reviewFlags(job.candidates, pass.flaggedIndexes);
	return job.candidates.flatMap((candidate, i) => {
		const review = reviews[i];
		return !flags.includes(i) &&
			!job.skippedCandidateIndexes?.includes(i) &&
			!job.savedCandidateIndexes?.includes(i) &&
			candidate.duplicateRisk === 'low' &&
			!candidate.metadata.curatorEditedAt &&
			candidate.metadata.reviewMode === 'independent' &&
			review?.candidateIndex === i &&
			review.verdict === 'accept' &&
			!review.editorialNote &&
			review.sourceSupport === 'strong' &&
			review.answerQuality === 'clear'
			? [i]
			: [];
	});
}
