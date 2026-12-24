import { redirect } from '@sveltejs/kit';

// The status page is hosted apart from the app so it stays up when the app doesn't.
export const GET = () => redirect(307, 'https://status.learnterms.com');
