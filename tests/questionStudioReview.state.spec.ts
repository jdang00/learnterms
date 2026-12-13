import { ConvexError } from 'convex/values';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
	StudioReview,
	ReviewCursor,
	unflaggedPicks,
	decideAndAdvance,
	nextUndecided,
	distribute,
	readSavedCounts
} from '../src/lib/admin/question-studio/questionStudioReview.svelte';
import {
	coverageRows,
	openDraftIndexes,
	withCurrentOverlaps,
	runTelemetry,
	type AgentJob
} from '../src/lib/admin/question-studio/questionStudioRun';

function job(id: string, topics: string[], revision = 0) {
	return {
		_id: id,
		production: {},
		candidates: topics.map((topicId) => ({ topicId, metadata: { curatorRevision: revision } }))
	} as unknown as AgentJob;
}

beforeEach(() => {
	const data = new Map<string, string>();
	vi.stubGlobal('sessionStorage', {
		getItem: (key: string) => data.get(key) ?? null,
		setItem: (key: string, value: string) => data.set(key, value),
		removeItem: (key: string) => data.delete(key)
	});
});
afterEach(() => vi.unstubAllGlobals());

test('picks follow the source decision through compaction, reset, resume and edits', () => {
	const state = new StudioReview();
	state.sync(job('first', ['a', 'b', 'c']));
	expect(state.selected.size).toBe(0);
	state.set([1, 2]);
	state.sync(job('first', ['b', 'c']));
	expect([...state.selected]).toEqual([0, 1]);
	state.reset();
	state.sync(job('second', ['b', 'c']));
	expect(state.selected.size).toBe(0);
	state.sync(job('first', ['b', 'c']));
	expect([...state.selected]).toEqual([0, 1]);
	state.sync(job('first', ['b', 'c'], 1));
	expect(state.selected.size).toBe(0);
	expect(sessionStorage.getItem('studio-picks:first')).toBeNull();
});

test('blocked or out-of-range picks are never restored or selected again by a stale event', () => {
	const state = new StudioReview();
	const run = job('run', ['a', 'b', 'c']);
	state.sync(run);
	state.set([0, 1, 2, 3]);
	state.sync({ ...run, savedCandidateIndexes: [0], skippedCandidateIndexes: [1] });
	expect([...state.selected]).toEqual([2]);
	state.toggle(1);
	expect([...state.selected]).toEqual([2]);
	state.sync(run);
	expect([...state.selected]).toEqual([2]);
});

test('closing a phone sheet continues flag navigation from the last question in the same run', () => {
	const cursor = new ReviewCursor();
	const run = job('run', ['a', 'b', 'c', 'd']);
	expect(cursor.position(run, null, false)).toBeNull();
	expect(cursor.position(run, null, true)).toBe(0);
	cursor.remember(run, 2);
	cursor.remember(run, null);
	expect(cursor.position(run, null, false)).toBe(2);
	expect(cursor.position(run, 0, false)).toBe(0);
	expect(cursor.position(job('run', ['b', 'c', 'd']), null, false)).toBe(1);
	expect(cursor.position(job('run', ['b', 'd']), null, false)).toBeNull();
	expect(cursor.position(job('next', ['a', 'c']), null, false)).toBeNull();
});

test('bulk save conflicts affect only the current picks, and clearing them never saves or skips a draft', () => {
	const state = new StudioReview();
	state.sync(job('run', ['a', 'b', 'c', 'd']));
	state.set([2, 0, 1]);
	expect(state.saveError(new ConvexError({ code: 'STUDIO_OVERLAP', indexes: [2, 0, 3, 2] }))).toBe(
		''
	);
	expect(state.conflicts).toEqual([0, 2]);
	state.toggle(0);
	expect(state.conflicts).toEqual([2]);
	state.set([...state.selected].filter((i) => !state.conflicts.includes(i)));
	expect([...state.selected]).toEqual([1]);
	expect(state.conflicts).toEqual([]);
	expect(state.saveError(new ConvexError('Source changed.'))).toBe('Source changed.');
});

test('picks still work without storage', () => {
	vi.stubGlobal('sessionStorage', undefined);
	const state = new StudioReview();
	state.sync(job('run', ['a']));
	state.toggle(0);
	expect([...state.selected]).toEqual([0]);
	state.sync(job('other', ['a']));
	expect(state.selected.size).toBe(0);
});

test('restore only valid counts, keep adjustments bounded', () => {
	const counts = { learn: 9, clinical: 4, criticalThinking: 1 };
	expect(readSavedCounts(counts)).toEqual(counts);
	for (const learn of [-1, 60, 0.5, null, NaN, '6'])
		expect(readSavedCounts({ ...counts, learn })).toBeNull();
	expect(distribute(counts, NaN)).toEqual(counts);
	expect(distribute(counts, 120)).toEqual({ ...counts, learn: 55 });
	expect(Object.values(distribute(counts, 0)).reduce((sum, n) => sum + n, 0)).toBe(1);
});

test('coverage shows unique eligible pages and the right questions after skipping', () => {
	const run = job('run', ['a', 'b', 'c']);
	const pages = [
		[2, 3, 3],
		[3, 5],
		[5, 9]
	];
	for (const [i, c] of run.candidates.entries()) c.sourcePageNumbers = pages[i];
	run.production!.supportPages = { learn: [2, 3, 4], clinical: [3, 5], criticalThinking: [9] };
	run.skippedCandidateIndexes = [2];
	const rows = coverageRows({ job: run, candidates: run.candidates, reviews: [] });
	expect(rows.map((r) => [r.page, r.indexes, r.kept])).toEqual([
		[2, [0], 1],
		[3, [0, 1], 2],
		[4, [], 0],
		[5, [1], 1],
		[9, [], 0]
	]);
});

test('review skips saved, selected and skipped items, wraps, and stays put after a failed skip', async () => {
	const run = job('run', ['a', 'b', 'c', 'd', 'e']);
	run.status = 'ready';
	run.skippedCandidateIndexes = [1];
	run.savedCandidateIndexes = [3];
	const picks = new Set([2]);
	expect(nextUndecided(run, picks, 0)).toBe(4);
	expect(nextUndecided(run, picks, 4)).toBe(0);
	const select = vi.fn(),
		skip = vi.fn(async () => false),
		jump = vi.fn();
	await decideAndAdvance(run, picks, 0, 'skip', select, skip, jump);
	expect(jump).not.toHaveBeenCalled();
	expect(select).not.toHaveBeenCalled();
	await decideAndAdvance(run, picks, 0, 'keep', select, skip, jump);
	expect(select).toHaveBeenCalledWith(0);
	expect(jump).toHaveBeenCalledWith(4);
	await decideAndAdvance(run, picks, 4, 'skip', select, async () => true, jump);
	expect(jump).toHaveBeenLastCalledWith(0);
	expect(nextUndecided(run, new Set([2, 4]), 0)).toBeNull();
});

test('unflagged bulk selection excludes edits, pending checks, overlap and earlier decisions', () => {
	const run = job('run', ['a', 'b', 'c', 'd', 'e', 'f', 'g']);
	run.status = 'ready';
	const pass = { checked: 7, suggestions: 0, flaggedIndexes: [1] };
	run.production!.editorial = pass;
	run.skippedCandidateIndexes = [2];
	run.savedCandidateIndexes = [3];
	run.candidates.forEach((q, i) => {
		q.stem = 'Which distance is smaller?';
		q.rationale = 'The shorter separation gives the smaller distance.';
		q.options = ['1 m', '2 m', '3 m', '4 m'];
		q.correctAnswers = ['1 m'];
		q.duplicateRisk = i === 4 ? 'medium' : 'low';
		q.metadata.reviewMode = 'independent';
		if (i === 5) q.metadata.curatorEditedAt = 1;
	});
	const reviews = run.candidates.map((_, i) => ({
		candidateIndex: i,
		verdict: 'accept' as const,
		sourceSupport: 'strong' as const,
		answerQuality: 'clear' as const,
		reasons: [],
		editorialNote: i === 6 ? 'Check claim' : undefined
	}));
	expect(unflaggedPicks(run, reviews)).toEqual([0]);
	expect(openDraftIndexes(run)).toEqual([0, 1, 4, 5, 6]);
	const refreshed = withCurrentOverlaps(run, { medium: [0], high: [5], limited: false });
	expect(refreshed.overlapCheck).toBe('complete');
	expect(refreshed.candidates[0].duplicateRisk).toBe('medium');
	expect(refreshed.candidates[4].duplicateRisk).toBe('medium');
	expect(refreshed.candidates[5].duplicateRisk).toBe('high');
	expect(unflaggedPicks(refreshed, reviews)).toEqual([]);
	expect(run.candidates[0].duplicateRisk).toBe('low');
	for (const result of [undefined, null, { medium: [], high: [], limited: true }]) {
		expect(unflaggedPicks(withCurrentOverlaps(run, result), reviews)).toEqual([]);
	}
	const original = run.candidates[0].rationale;
	run.candidates[0].rationale = 'The other lengths are not given as alternatives.';
	expect(unflaggedPicks(run, reviews)).toEqual([]);
	run.candidates[0].rationale = original;
	expect(unflaggedPicks(run, [])).toEqual([]);
	pass.checked--;
	expect(unflaggedPicks(run, reviews)).toEqual([]);
	pass.checked++;
	run.production!.coverageWarning = 'Review incomplete';
	expect(unflaggedPicks(run, reviews)).toEqual([]);
});

test('spend distinguishes drafted and saved items and suppresses unit costs for incomplete usage', () => {
	const run = job('job', ['a', 'b', 'c', 'd']);
	run.createdAt = 10;
	run.status = 'running';
	run.requestedCount = 4;
	run.production!.reservedUsd = 0.2;
	run.usage = {
		calls: 5,
		failedCalls: 0,
		costUsd: 0.6,
		costKnownCalls: 5,
		inputTokens: 1500,
		outputTokens: 800,
		reasoningTokens: 130,
		latencyMsTotal: 4200,
		byStage: []
	};
	const stats = () =>
		runTelemetry({ job: run, candidates: run.candidates, reviews: [], now: 1010 })!;
	expect(stats()).toMatchObject({
		saved: 0,
		drafted: 4,
		costPerSaved: undefined,
		costPerDraft: 0.15,
		reservedUsd: 0.2
	});
	run.savedCandidateIndexes = [0, 2];
	run.status = 'ready';
	run.completedAt = 810;
	expect(stats()).toMatchObject({ saved: 2, costPerSaved: 0.3, reservedUsd: undefined });
	run.usage.costKnownCalls--;
	expect(stats()).toMatchObject({
		costComplete: false,
		costPerSaved: undefined,
		costPerDraft: undefined
	});
});
