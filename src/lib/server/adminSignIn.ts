/** Keep shared review links local and rebuild the target from the run ID alone.
 * The Studio page still resolves the ID against the signed-in curator's queue. */
export function adminSignIn(url: URL) {
	const studio = '/admin/question-studio';
	if (url.pathname !== studio && url.pathname !== studio + '/') return '/sign-in';
	const runs = url.searchParams.getAll('run');
	const run = runs.length === 1 && /^[a-z0-9]{20,64}$/.test(runs[0]) ? runs[0] : null;
	const target = run ? studio + '?run=' + run : studio;
	return '/sign-in?' + new URLSearchParams({ redirect_url: target }).toString();
}
