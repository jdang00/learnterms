import { beforeEach, expect, test, vi } from 'vitest';
import { load } from '../../src/routes/admin/question-studio/+page.server';
const mocks = vi.hoisted(() => ({ convexLoad: vi.fn(), requireConvexSession: vi.fn() }));
vi.mock('convex-svelte/sveltekit', () => ({ convexLoad: mocks.convexLoad }));
vi.mock('#lib/server/convex.js', () => ({ requireConvexSession: mocks.requireConvexSession }));

beforeEach(() => {
	vi.resetAllMocks();
	mocks.requireConvexSession.mockReturnValue('curator');
	mocks.convexLoad
		.mockResolvedValueOnce({ data: { cohortId: 'cohort' } })
		.mockResolvedValueOnce({ data: [] })
		.mockResolvedValueOnce({ data: [{ jobId: 'new' }, { jobId: 'older' }] })
		.mockResolvedValueOnce({ data: [] });
});
test.each([
	['', 'new', false],
	['?run=older', 'older', false],
	['?setup=1', null, false],
	['?setup=1&run=older', 'older', false],
	['?run=closed-or-foreign', null, true]
])(
	'only resume a run in the current curator queue at %s',
	async (query, initialRunId, unavailable) => {
		const url = new URL('https://example.org/admin/question-studio' + query);
		const result = await load({ locals: {}, url } as never);
		expect(result).toMatchObject({ initialRunId, unavailable });
		expect(mocks.requireConvexSession).toHaveBeenCalledTimes(1);
		expect(mocks.convexLoad).toHaveBeenCalledTimes(4);
		expect(mocks.convexLoad.mock.calls[2][1]).toEqual({});
	}
);
