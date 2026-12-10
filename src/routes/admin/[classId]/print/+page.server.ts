import { requireConvexSession } from '#lib/server/convex.js';
import { convexLoad } from 'convex-svelte/sveltekit';
import { redirect } from '@sveltejs/kit';
import { api } from '../../../../convex/_generated/api';
import type { Id } from '../../../../convex/_generated/dataModel';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	requireConvexSession(locals);
	const classId = params.classId as Id<'class'>;
	try {
		const [documents, modules, classInfo, subscription] = await Promise.all([
			convexLoad(api.print.documents.list, { classId }),
			convexLoad(api.module.getAdminModulesWithQuestionCounts, { classId }),
			convexLoad(api.class.getClassById, { id: classId }),
			convexLoad(api.polar.getCurrentUserWithSubscription, {})
		]);
		return { classId, documents, modules, classInfo, subscription };
	} catch {
		redirect(307, '/admin');
	}
};
