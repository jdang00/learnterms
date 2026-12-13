import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { page } from '$app/state';
import { untrack } from 'svelte';
import { useQuery, useConvexClient } from 'convex-svelte';
import { openDraftIndexes, withCurrentOverlaps, type SelectionCheck } from './questionStudioRun';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';

export function useStudioJob(selected: () => Id<'questionStudioJobs'> | null) {
	const jobId = $derived(selected());
	// Keep a refresh on the open batch, including when switching from a copied link.
	let previous = untrack(selected);
	$effect(() => {
		const next = jobId;
		if (previous === next) return;
		previous = next;
		const search = next ? '?run=' + encodeURIComponent(next) : '?setup=1';
		void goto(resolve(`admin/question-studio${search}`), {
			replace: true,
			shallow: true,
			state: untrack(() => page.state)
		});
	});
	const progress = useQuery(api.questionStudio.jobs.getGenerationJob, () =>
		jobId ? { jobId, progressOnly: true } : 'skip'
	);
	const drafts = useQuery(api.questionStudio.jobs.listReviewDrafts, () =>
		jobId ? { jobId } : 'skip'
	);
	// Wait for both initial snapshots so a reload never clears stored picks.
	const snapshot = $derived(
		progress.data && progress.data._id === jobId && drafts.data
			? { ...progress.data, candidates: drafts.data }
			: undefined
	);
	const client = useConvexClient();
	const request = $derived.by(() => {
		if (snapshot?.status !== 'ready' || !snapshot.production || snapshot.dismissedAt) return;
		const candidateIndexes = openDraftIndexes(snapshot);
		if (!candidateIndexes.length) return;
		return { jobId: snapshot._id, candidateIndexes };
	});
	let checked = $state.raw<{ request: typeof request; result: SelectionCheck | null }>();
	// A one-shot comparison keeps an open review off the write path of every
	// concurrent worker. Ignore late results after switching runs or editing.
	$effect(() => {
		const current = request;
		if (!current) return;
		let active = true;
		const timer = setTimeout(() => {
			void client.query(api.questionStudio.preflight.checkSelection, current).then(
				(result) => {
					if (active) checked = { request: current, result };
				},
				() => {
					if (active) checked = { request: current, result: null };
				}
			);
		}, 200);
		return () => {
			active = false;
			clearTimeout(timer);
		};
	});
	const data = $derived(
		snapshot && request
			? withCurrentOverlaps(snapshot, checked?.request === request ? checked.result : undefined)
			: snapshot
	);
	return {
		get loading() {
			return progress.isLoading || drafts.isLoading;
		},
		get data() {
			return data;
		}
	};
}
