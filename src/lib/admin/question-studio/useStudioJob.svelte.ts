import { useQuery } from 'convex-svelte';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';

export function useStudioJob(selected: () => Id<'questionStudioJobs'> | null) {
	const jobId = $derived(selected());
	const progress = useQuery(api.questionStudio.jobs.getGenerationJob, () =>
		jobId ? { jobId, progressOnly: true } : 'skip'
	);
	const drafts = useQuery(api.questionStudio.jobs.listReviewDrafts, () =>
		jobId ? { jobId } : 'skip'
	);
	// Wait for both initial snapshots so a reload never clears stored picks.
	const data = $derived(
		progress.data && progress.data._id === jobId && drafts.data
			? { ...progress.data, candidates: drafts.data }
			: undefined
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
