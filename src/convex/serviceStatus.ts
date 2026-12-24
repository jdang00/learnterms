import { v } from 'convex/values';
import { httpAction, internalQuery } from './_generated/server';
import { internal } from './_generated/api';
import { CLAUDE_SONNET } from './aiModels';

const RECENT_MS = 2 * 60 * 60 * 1000;
const MAX_RUNS = 20;

/** Outcomes of real AI work started since `since`. Counts only, never content. */
export const recentAiRuns = internalQuery({
	args: { since: v.number() },
	handler: async (ctx, { since }) => {
		const [studio, assist, documents] = await Promise.all([
			ctx.db
				.query('questionStudioJobs')
				.withIndex('by_creation_time', (q) => q.gte('_creationTime', since))
				.order('desc')
				.take(MAX_RUNS),
			ctx.db
				.query('questionAssistRuns')
				.withIndex('by_creation_time', (q) => q.gte('_creationTime', since))
				.order('desc')
				.take(MAX_RUNS),
			ctx.db
				.query('documentIngestionJobs')
				.withIndex('by_creation_time', (q) => q.gte('_creationTime', since))
				.order('desc')
				.take(MAX_RUNS)
		]);
		// A curator cancelling a run is stored as a failure but isn't one.
		const outcomes = [
			...studio.filter((job) => job.statusText !== 'Cancelled').map((job) => job.status),
			...assist.map((run) => run.status),
			...documents.map((job) => job.status)
		];
		const failed = outcomes.filter((status) => status === 'failed').length;
		const succeeded = outcomes.filter((status) =>
			['ready', 'done', 'complete'].includes(status)
		).length;
		return { succeeded, failed };
	}
});

/** Proves the key and the API work without running a model, so checking is free. */
async function reachable(url: string, init: RequestInit, expected = 200) {
	try {
		const response = await fetch(url, { ...init, signal: AbortSignal.timeout(6000) });
		await response.body?.cancel();
		return response.status === expected;
	} catch {
		return false;
	}
}

/** AI health for status.learnterms.com. Needs STATUS_TOKEN; without it the route is a 404. */
export const aiStatus = httpAction(async (ctx, request) => {
	const token = process.env.STATUS_TOKEN;
	if (!token || request.headers.get('authorization') !== `Bearer ${token}`) {
		return new Response('Not found', { status: 404 });
	}
	const [openai, anthropic, openrouter, recent] = await Promise.all([
		// The key is restricted to the endpoints the app uses. An accepted key gets a 400 for an
		// empty request; a rejected one gets a 401 or 403.
		reachable(
			'https://api.openai.com/v1/chat/completions',
			{
				method: 'POST',
				headers: {
					authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
					'content-type': 'application/json'
				},
				body: '{}'
			},
			400
		),
		reachable(`https://api.anthropic.com/v1/models/${CLAUDE_SONNET}`, {
			headers: {
				'x-api-key': process.env.ANTHROPIC_API_KEY ?? '',
				'anthropic-version': '2023-06-01'
			}
		}),
		reachable('https://openrouter.ai/api/v1/key', {
			headers: { authorization: `Bearer ${process.env.OPENROUTER_API_KEY}` }
		}),
		ctx.runQuery(internal.serviceStatus.recentAiRuns, { since: Date.now() - RECENT_MS })
	]);
	return Response.json(
		{ providers: { openai, anthropic, openrouter }, recent },
		{ headers: { 'cache-control': 'no-store' } }
	);
});
