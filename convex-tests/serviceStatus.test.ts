/// <reference types="vite/client" />
import { afterEach, expect, test, vi } from 'vitest';
import { convexTest } from 'convex-test';
import polar from '@convex-dev/polar/test';
import schema from '../src/convex/schema';
import { api, internal } from '../src/convex/_generated/api';

const modules = import.meta.glob('../src/convex/**/*.ts');

function setup() {
	const t = convexTest(schema, modules);
	polar.register(t);
	return t;
}

afterEach(() => {
	vi.unstubAllEnvs();
	vi.unstubAllGlobals();
});

test('ping reports whether a database read worked and nothing else', async () => {
	const t = setup();
	expect(await t.query(api.publicQueries.ping, { at: 5 })).toEqual({ ok: false, at: 5 });
	await t.run((ctx) =>
		ctx.db.insert('school', { name: 'School', description: '', metadata: {}, updatedAt: 1 })
	);
	expect(await t.query(api.publicQueries.ping, { at: 6 })).toEqual({ ok: true, at: 6 });
});

test('AI status is hidden without the right token, even when none is configured', async () => {
	const t = setup();
	const upstream = vi.fn();
	vi.stubGlobal('fetch', upstream);
	vi.stubEnv('STATUS_TOKEN', '');
	expect((await t.fetch('/status/ai')).status).toBe(404);
	expect(
		(await t.fetch('/status/ai', { headers: { authorization: 'Bearer undefined' } })).status
	).toBe(404);
	vi.stubEnv('STATUS_TOKEN', 'right');
	expect((await t.fetch('/status/ai', { headers: { authorization: 'Bearer wrong' } })).status).toBe(
		404
	);
	expect(upstream).not.toHaveBeenCalled();
});

test('AI status reports each provider without ever running a model', async () => {
	const t = setup();
	vi.stubEnv('STATUS_TOKEN', 'right');
	let openaiStatus = 400;
	const upstream = vi.fn(async (url: string, _init?: RequestInit) => {
		if (url.includes('anthropic')) throw new Error('offline');
		return new Response('{}', { status: url.includes('openai.com') ? openaiStatus : 200 });
	});
	vi.stubGlobal('fetch', upstream);
	const read = async () => {
		const response = await t.fetch('/status/ai', { headers: { authorization: 'Bearer right' } });
		expect(response.status).toBe(200);
		return response.json();
	};
	expect(await read()).toEqual({
		providers: { openai: true, anthropic: false, openrouter: true },
		recent: { succeeded: 0, failed: 0 }
	});
	for (const rejected of [401, 403, 429, 500]) {
		openaiStatus = rejected;
		expect((await read()).providers.openai).toBe(false);
	}
	for (const [, init] of upstream.mock.calls) expect(init?.body ?? '{}').toBe('{}');
});

test('recent AI runs count outcomes inside the window and skip runs in progress', async () => {
	const t = setup();
	await t.run(async (ctx) => {
		const schoolId = await ctx.db.insert('school', {
			name: 'School',
			description: '',
			metadata: {},
			updatedAt: 1
		});
		const cohortId = await ctx.db.insert('cohort', {
			name: 'Cohort',
			schoolId,
			startYear: '2026',
			endYear: '2027',
			classCode: 'JOIN',
			metadata: {},
			updatedAt: 1
		});
		const documentId = await ctx.db.insert('contentLib', { title: 'Doc', updatedAt: 1, cohortId });
		for (const status of ['complete', 'complete', 'failed', 'processing'] as const) {
			await ctx.db.insert('documentIngestionJobs', {
				documentId,
				actor: 'test',
				status,
				createdAt: 1
			});
		}
	});
	const recent = internal.serviceStatus.recentAiRuns;
	expect(await t.query(recent, { since: 0 })).toEqual({ succeeded: 2, failed: 1 });
	expect(await t.query(recent, { since: Date.now() + 60_000 })).toEqual({
		succeeded: 0,
		failed: 0
	});
});
