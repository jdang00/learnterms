import { requireConvexSession } from '#lib/server/convex.js';
import { convexLoad } from 'convex-svelte/sveltekit';
import { isRedirect, redirect } from '@sveltejs/kit';
import { api } from '../../../../../convex/_generated/api';
import type { Id } from '../../../../../convex/_generated/dataModel';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	requireConvexSession(locals);
	try {
		const document = await convexLoad(api.print.documents.get, {
			documentId: params.documentId as Id<'printDocuments'>
		});
		if (!document.data || document.data.classId !== params.classId)
			redirect(307, `/admin/${params.classId}/print`);
		return { document };
	} catch (error) {
		if (isRedirect(error)) throw error;
		redirect(307, `/admin/${params.classId}/print`);
	}
};
