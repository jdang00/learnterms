import type { PageServerLoad } from './$types';
import { convexLoad } from 'convex-svelte/sveltekit';
import { requireConvexSession } from '#lib/server/convex.js';
import { api } from '../../../convex/_generated/api';

export const load: PageServerLoad = async ({ locals, url }) => {
	const userId = requireConvexSession(locals);
	const [convexUser, semesters, openRuns] = await Promise.all([
		convexLoad(api.users.getUserById, { id: userId }),
		convexLoad(api.semester.getAllSemesters, {}),
		convexLoad(api.questionStudio.jobs.listOpenRuns, {})
	]);
	const cohortId = convexUser.data?.cohortId;
	const classes = await convexLoad(api.class.getUserClasses, cohortId ? { id: cohortId } : 'skip');
	const requested = url.searchParams.get('run');
	const own = openRuns.data ?? [];
	const initialRun = requested
		? own.find((r) => r.jobId === requested)
		: url.searchParams.get('setup') === '1'
			? undefined
			: own[0];
	const initialRunId = initialRun?.jobId ?? null;
	return {
		convexUser,
		semesters,
		openRuns,
		classes,
		initialRunId,
		unavailable: !!requested && !initialRunId
	};
};
