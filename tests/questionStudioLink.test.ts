import { test, expect } from 'bun:test';
import { adminSignIn } from '../src/lib/server/adminSignIn';

const path = '/admin/question-studio';
const id = 'n5' + 'a'.repeat(30);
const local = (path: string) => new URL(path, 'https://learnterms.example');

test('shared runs resume after sign-in with only the local Studio path and the run ID', () => {
	const signin = local(
		adminSignIn(local(path + '/?run=' + id + '&redirect_url=https://example.org&extra=123#ignored'))
	);
	expect(signin.pathname).toBe('/sign-in');
	expect([...signin.searchParams.entries()]).toEqual([['redirect_url', path + '?run=' + id]]);
	expect(signin.hash).toBe('');
});
test('invalid targets never control the redirect or change unrelated admin redirects', () => {
	for (const query of [
		'',
		'?run=//example.org',
		'?run=' + id + '&run=' + id,
		'?run=' + id + '%26x%3D1',
		'?run=' + id.repeat(10)
	]) {
		expect(local(adminSignIn(local(path + query))).searchParams.get('redirect_url')).toBe(path);
	}
	for (const route of ['/admin', '/admin/questions', path + '-other'])
		expect(adminSignIn(local(route + '?run=' + id))).toBe('/sign-in');
});
