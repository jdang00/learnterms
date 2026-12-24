import { redirect } from '@sveltejs/kit';

const STATUS_ORIGIN = 'https://status.learnterms.com';

// The status page is hosted apart from the app so it stays up when the app doesn't.
export const GET = () => redirect(307, STATUS_ORIGIN, { external: [STATUS_ORIGIN] });
