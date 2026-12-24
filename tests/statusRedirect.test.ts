import { expect, test } from 'bun:test';
import { isRedirect } from '@sveltejs/kit';
import { GET } from '../src/routes/status/+server';

test('/status sends people to the separately hosted status page', () => {
	let thrown: unknown;
	try {
		GET();
	} catch (error) {
		thrown = error;
	}
	expect(isRedirect(thrown)).toBe(true);
	expect(thrown).toMatchObject({ status: 307, location: 'https://status.learnterms.com' });
});
