import { wordingConcern } from '../../../convex/questionStudio/checks';
import { questionTypes } from './questionStudioTypes';
import type { FunctionReturnType } from 'convex/server';
import { api } from '../../../convex/_generated/api';
import type { CandidateQuestion, QuestionType } from './questionStudioTypes';

export type AgentJob = NonNullable<
	FunctionReturnType<typeof api.questionStudio.jobs.getGenerationJob>
> & { overlapCheck?: 'checking' | 'complete' | 'limited' | 'unavailable' };

export type SelectionCheck = FunctionReturnType<typeof api.questionStudio.preflight.checkSelection>;

export function openDraftIndexes(job: AgentJob) {
	const done = new Set([
		...(job.savedCandidateIndexes ?? []),
		...(job.skippedCandidateIndexes ?? [])
	]);
	return job.candidates.flatMap((_, i) => (done.has(i) ? [] : [i]));
}

/** Preserve warnings from generation. Reopening a batch can reveal work
 * another curator started later. The publication transaction checks again. */
export function withCurrentOverlaps(
	job: AgentJob,
	result: SelectionCheck | null | undefined
): AgentJob {
	if (!result) return { ...job, overlapCheck: result === null ? 'unavailable' : 'checking' };
	const high = new Set(result.high),
		medium = new Set(result.medium);
	return {
		...job,
		overlapCheck: result.limited ? 'limited' : 'complete',
		candidates: job.candidates.map((candidate, i) => {
			if (high.has(i)) return { ...candidate, duplicateRisk: 'high' as const };
			if (medium.has(i) && candidate.duplicateRisk === 'low')
				return { ...candidate, duplicateRisk: 'medium' as const };
			return candidate;
		})
	};
}
export type CandidateReview = FunctionReturnType<
	typeof api.questionStudio.jobs.getGenerationJobReviews
>[number];

export type PlannedSlot = { questionType?: QuestionType; topicTitle?: string };

export type RunRow =
	| {
			kind: 'candidate';
			key: string;
			index: number;
			candidate: CandidateQuestion;
			review?: CandidateReview;
			saved: boolean;
	  }
	| { kind: 'pending'; key: string; slot: PlannedSlot; writing: boolean }
	| { kind: 'cut'; key: string; slot: PlannedSlot; reason: string };

/**
 * The reviewer indexes verdicts against the pre-filter draft list, then stores only the
 * survivors. So the nth surviving verdict describes the nth candidate we display, and the
 * rejected ones describe slots that never made it.
 */
export function acceptedReviews(reviews: CandidateReview[]): CandidateReview[] {
	return reviews.filter((review) => review.verdict !== 'reject');
}

export function rejectedReviews(reviews: CandidateReview[]): CandidateReview[] {
	return reviews.filter((review) => review.verdict === 'reject');
}

/** One entry per question the planner intends to write, in the order workers take them. */
export function plannedSlots(job?: AgentJob | null): PlannedSlot[] {
	if (!job) return [];
	if (job.production && job.requestedCounts)
		return questionTypes.flatMap((questionType) =>
			Array.from({ length: job.requestedCounts![questionType] }, () => ({ questionType }))
		);
	const batches = job.plan?.workerBatches ?? [];
	if (batches.length === 0)
		return Array.from({ length: Math.max(0, job.requestedCount) }, () => ({}));
	return batches.flatMap((batch) =>
		Array.from({ length: Math.max(0, batch.plannedCount) }, (_, offset) => ({
			questionType: batch.questionType,
			topicTitle: batch.topicTitles[offset % Math.max(1, batch.topicTitles.length)]
		}))
	);
}

/** The learning objective the planner assigned to a candidate's topic, when it recorded one. */
export function objectiveForCandidate(
	job: AgentJob | null | undefined,
	candidate: CandidateQuestion
): string {
	const allocation = job?.plan?.topicAllocations?.find(
		(item) => item.topicId === candidate.topicId
	);
	return candidate.objective?.trim() || allocation?.notes?.trim() || '';
}

export function buildRunRows(options: {
	job?: AgentJob | null;
	candidates: CandidateQuestion[];
	reviews: CandidateReview[];
	savedIndexes: Set<number>;
}): RunRow[] {
	const { job, candidates, reviews, savedIndexes } = options;
	const slots = plannedSlots(job);
	const kept = acceptedReviews(reviews);
	const rows: RunRow[] = candidates.map((candidate, index) => ({
		kind: 'candidate',
		key: `c:${index}`,
		index,
		candidate,
		review: kept[index],
		saved: savedIndexes.has(index)
	}));

	if (job?.production && job.requestedCounts) {
		const production = job.production;
		const missing = questionTypes.flatMap((questionType) =>
			Array.from(
				{
					length: Math.max(
						0,
						job.requestedCounts![questionType] -
							candidates.filter((c) => c.questionType === questionType).length
					)
				},
				() => ({ questionType })
			)
		);
		missing.forEach((slot, i) => {
			if (job.status === 'running' || job.status === 'queued')
				rows.push({ kind: 'pending', key: 'p:' + i, slot, writing: i === 0 });
			else
				rows.push({
					kind: 'cut',
					key: 'x:' + i,
					slot,
					reason: production.reasons[i] ?? job.statusText
				});
		});
		return rows;
	}
	const cuts: Array<{ reason: string }> = [
		...rejectedReviews(reviews).map((review) => ({
			reason: review.reasons[0] ?? 'Cut during review.'
		})),
		...Array.from({ length: job?.blockedDuplicateCount ?? 0 }, () => ({
			reason: 'Blocked as a near-duplicate of a question already in this module.'
		}))
	];

	const running = job?.status === 'queued' || job?.status === 'running';
	const remaining = Math.max(0, slots.length - candidates.length - cuts.length);

	cuts.forEach((cut, offset) => {
		rows.push({
			kind: 'cut',
			key: `x:${offset}`,
			slot: slots[candidates.length + offset] ?? {},
			reason: cut.reason
		});
	});

	for (let offset = 0; offset < remaining; offset++) {
		const slot = slots[candidates.length + cuts.length + offset] ?? {};
		if (running) {
			rows.push({ kind: 'pending', key: `p:${offset}`, slot, writing: offset === 0 });
		} else {
			rows.push({
				kind: 'cut',
				key: `p:${offset}`,
				slot,
				reason: 'Not returned — the agent could not support this slot from your source.'
			});
		}
	}

	return rows;
}

export type RunPhase = 'planning' | 'writing' | 'checking' | 'ready' | 'failed';

export function runPhase(job?: AgentJob | null): RunPhase {
	if (!job) return 'planning';
	if (job.status === 'ready') return 'ready';
	if (job.status === 'failed') return 'failed';
	if (!job.plan) return 'planning';
	const batchCount = job.workerBatchCount ?? job.plan.workerBatches.length;
	const done = (job.completedWorkerCount ?? 0) + (job.failedWorkerCount ?? 0);
	if (batchCount > 0 && done >= batchCount) return 'checking';
	return 'writing';
}

export function runHeadline(job: AgentJob | null | undefined, candidateCount: number): string {
	const phase = runPhase(job);
	const planned = plannedSlots(job).length || job?.requestedCount || 0;
	if (phase === 'planning') return 'Reading your source';
	if (phase === 'writing' && job?.production && job.production.round > 1)
		return 'Filling gaps · ' + candidateCount + ' of ' + planned;
	if (phase === 'writing') return `Writing ${candidateCount} of ${planned}`;
	if (phase === 'checking') return 'Checking every question';
	if (phase === 'failed') return job?.statusText || 'Run stopped';
	return candidateCount < planned
		? candidateCount + ' of ' + planned + ' ready'
		: candidateCount + ' ready to review';
}

/** Why a curator should read a draft more carefully, or '' when nothing stood out. */
export function candidateConcern(candidate: CandidateQuestion, review?: CandidateReview): string {
	const overlap =
		candidate.duplicateRisk === 'high'
			? 'This likely repeats another question.'
			: candidate.duplicateRisk === 'medium'
				? 'Check for overlap with an existing question or open draft.'
				: '';
	const caution = wordingConcern(candidate)?.note;
	const notices = [...new Set([review?.editorialNote, caution, overlap].filter(Boolean))];
	if (notices.length) return notices.join(' ');
	if (review?.sourceSupport === 'weak')
		return review.reasons[0] ?? 'The document only weakly supports this question.';
	if (review?.answerQuality === 'ambiguous')
		return review.reasons[0] ?? 'More than one option could be read as correct.';
	return '';
}

export type JobActivity = FunctionReturnType<
	typeof api.questionStudio.jobs.getGenerationJobActivity
>;
export type JobEvent = JobActivity['events'][number];
export type CohortRunHistory = FunctionReturnType<
	typeof api.questionStudio.jobs.listCohortGenerationJobs
>;
export type CohortRun = CohortRunHistory['runs'][number];

const STALL_AFTER_MS = 45_000;

export type RunTelemetry = {
	elapsedMs: number;
	queueWaitMs?: number;
	drafted: number;
	planned: number;
	saved: number;
	attempts?: number;
	cut: number;
	workersRunning: number;
	workersDone: number;
	workersTotal: number;
	calls: number;
	failedCalls: number;
	totalTokens: number;
	costUsd: number;
	costComplete: boolean;
	costEstimated?: boolean;
	costPerSaved?: number;
	costPerDraft?: number;
	reservedUsd?: number;
	byStage: NonNullable<AgentJob['usage']>['byStage'];
	secondsPerQuestion?: number;
	projectedRemainingMs?: number;
	budgetRemainingPercent?: number;
	stalledForMs?: number;
};

/** Everything the run's instrument row reports, derived from what the job already stores. */
export function runTelemetry(options: {
	job?: AgentJob | null;
	candidates: CandidateQuestion[];
	reviews: CandidateReview[];
	activity?: JobActivity | null;
	now: number;
}): RunTelemetry | null {
	const { job, candidates, reviews, activity, now } = options;
	if (!job) return null;
	const running = job.status === 'queued' || job.status === 'running';
	const endedAt = job.completedAt ?? (running ? now : job.updatedAt);
	const planned = plannedSlots(job).length || job.requestedCount || 0;
	const usage = job.usage;
	const totalTokens = (usage?.inputTokens ?? 0) + (usage?.outputTokens ?? 0);
	const workerStates = job.workerStates ?? [];
	const workersDone = workerStates.filter((state) => state.finishedAt !== undefined).length;
	const workersTotal = Math.max(
		workerStates.length,
		job.workerBatchCount ?? job.plan?.workerBatches?.length ?? 0,
		workersDone
	);
	const saved = job.savedCandidateIndexes?.length ?? 0;
	const costUsd = usage?.costUsd ?? 0;
	const costComplete = Boolean(usage && usage.costKnownCalls >= usage.calls);
	const perQuestionMs =
		candidates.length > 0 ? (endedAt - job.createdAt) / candidates.length : undefined;
	const firstEventAt = activity?.events?.[0]?.at;
	const lastEventAt = activity?.events?.length
		? activity.events[activity.events.length - 1].at
		: undefined;
	const quietFor = running
		? now - Math.max(usage?.lastCallAt ?? 0, lastEventAt ?? job.createdAt)
		: 0;
	const budget = activity?.tokenBudget;

	return {
		elapsedMs: Math.max(0, endedAt - job.createdAt),
		queueWaitMs: firstEventAt ? Math.max(0, firstEventAt - job.createdAt) : undefined,
		drafted: candidates.length,
		planned,
		saved,
		attempts: job.production?.attempted,
		cut:
			job.production?.withheld ??
			rejectedReviews(reviews).length + (job.blockedDuplicateCount ?? 0),
		workersRunning: Math.max(0, workerStates.length - workersDone),
		workersDone,
		workersTotal,
		calls: usage?.calls ?? 0,
		failedCalls: usage?.failedCalls ?? 0,
		totalTokens,
		costUsd,
		costComplete,
		costEstimated: (usage?.costEstimatedCalls ?? 0) > 0,
		costPerSaved: costComplete && saved ? costUsd / saved : undefined,
		costPerDraft: costComplete && candidates.length ? costUsd / candidates.length : undefined,
		reservedUsd: running ? job.production?.reservedUsd : undefined,
		byStage: usage?.byStage ?? [],
		secondsPerQuestion: perQuestionMs ? perQuestionMs / 1000 : undefined,
		projectedRemainingMs:
			running && perQuestionMs && planned > candidates.length
				? perQuestionMs * (planned - candidates.length)
				: undefined,
		budgetRemainingPercent:
			budget && budget.capacity > 0
				? Math.round((budget.remaining / budget.capacity) * 100)
				: undefined,
		stalledForMs: quietFor >= STALL_AFTER_MS ? quietFor : undefined
	};
}

export type CoverageRow = {
	page?: number;
	indexes?: number[];
	topicId: string;
	topicTitle: string;
	planned: number;
	drafted: number;
	kept: number;
};

/** Planned questions per topic against what actually came back, so gaps are visible. */
export function coverageRows(options: {
	job?: AgentJob | null;
	candidates: CandidateQuestion[];
	reviews: CandidateReview[];
	savedIndexes?: Set<number>;
}): CoverageRow[] {
	const { job, candidates, reviews } = options;
	if (job?.production) {
		const support = job.production.supportPages;
		const pages = new Set(
			support ? Object.values(support).flat() : (job.selectedPageNumbers ?? [])
		);
		const skipped = new Set(job.skippedCandidateIndexes);
		const cited = new Map<number, number[]>();
		candidates.forEach((candidate, i) => {
			if (skipped.has(i)) return;
			for (const n of new Set(candidate.sourcePageNumbers)) {
				pages.add(n);
				const list = cited.get(n) ?? [];
				list.push(i);
				cited.set(n, list);
			}
		});
		return [...pages]
			.sort((a, b) => a - b)
			.map((page) => {
				const indexes = cited.get(page) ?? [];
				return {
					page,
					indexes,
					topicId: 'page-' + page,
					topicTitle: 'Page ' + page,
					planned: 0,
					drafted: indexes.length,
					kept: indexes.length
				};
			});
	}
	const allocations = job?.plan?.topicAllocations ?? [];
	const rows = new Map<string, CoverageRow>();
	for (const allocation of allocations) {
		const row = rows.get(allocation.topicId) ?? {
			topicId: allocation.topicId,
			topicTitle: allocation.topicTitle,
			planned: 0,
			drafted: 0,
			kept: 0
		};
		row.planned += allocation.plannedCount;
		rows.set(allocation.topicId, row);
	}
	const keptVerdicts = acceptedReviews(reviews);
	candidates.forEach((candidate, index) => {
		const row = rows.get(candidate.topicId) ?? {
			topicId: candidate.topicId,
			topicTitle: candidate.topicTitle,
			planned: 0,
			drafted: 0,
			kept: 0
		};
		row.drafted += 1;
		// Before the reviewer runs, every draft still counts as kept.
		if (keptVerdicts.length === 0 || keptVerdicts[index]) row.kept += 1;
		rows.set(candidate.topicId, row);
	});
	return [...rows.values()].sort(
		(a, b) => a.kept - b.kept || b.planned - a.planned || a.topicTitle.localeCompare(b.topicTitle)
	);
}

/** The reason the reviewer gave most often, which is how a weak source shows itself. */
export function topRejectReason(
	reviews: CandidateReview[]
): { reason: string; count: number } | null {
	const counts = new Map<string, number>();
	for (const review of rejectedReviews(reviews)) {
		const reason = review.reasons[0];
		if (!reason) continue;
		counts.set(reason, (counts.get(reason) ?? 0) + 1);
	}
	const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
	return top ? { reason: top[0], count: top[1] } : null;
}

export function formatDuration(ms: number): string {
	const seconds = Math.max(0, Math.round(ms / 1000));
	if (seconds < 60) return `${seconds}s`;
	const minutes = Math.floor(seconds / 60);
	return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

export function formatTokens(tokens: number): string {
	if (tokens < 1000) return String(tokens);
	return `${(tokens / 1000).toFixed(tokens < 10_000 ? 1 : 0)}k`;
}

export function unitPrice(usd: number): string {
	return usd >= 1 || usd === 0
		? formatUsd(usd)
		: usd < 0.0005
			? '<0.1¢'
			: (usd * 100).toFixed(1) + '¢';
}

export function formatUsd(amount: number): string {
	if (amount === 0) return '$0.00';
	return amount < 0.01 ? `$${amount.toFixed(4)}` : `$${amount.toFixed(2)}`;
}
