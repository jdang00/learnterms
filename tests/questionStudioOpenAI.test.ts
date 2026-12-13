import { describe, expect, test } from 'bun:test';
import { z } from 'zod/v4';
import { ASTRA, CLAUDE_OPUS, LUNA, SOL, TERRA } from '../src/convex/aiModels';
import {
	callOpenAI,
	estimateOpenAICost,
	measureOpenAIUsage
} from '../src/convex/questionStudio/openAI';
import { studioRoute } from '../src/convex/questionStudio/studioPolicy';
import {
	HARNESS_VERSION,
	PREVIOUS_VERSION,
	jobVersion
} from '../src/convex/questionStudio/version';
import { QuestionProviderError } from '../src/convex/questionStudio/provider';
import { runBudget } from '../src/convex/questionStudio/questionTypes';
import type { QualityCall } from '../src/convex/questionStudio/quality';
import { unitPrice } from '../src/lib/admin/question-studio/questionStudioRun';

const request: QualityCall = {
	stage: 'draft',
	thinking: 'medium',
	maxOutputTokens: 2000,
	system: 'Only use the passages.',
	context: 'Lesson 1',
	prompt: 'What follows?',
	schema: z.object({ answer: z.number().int() })
};
const usage = {
	prompt_tokens: 3000,
	completion_tokens: 1500,
	completion_tokens_details: { reasoning_tokens: 450 },
	prompt_tokens_details: { cached_tokens: 1000, cache_write_tokens: 500 }
};
const completion = {
	model: SOL,
	id: 'response',
	service_tier: 'default',
	usage,
	choices: [{ message: { content: JSON.stringify({ answer: 12 }) }, finish_reason: 'stop' }]
};
const fake =
	(reply: unknown, status = 200) =>
	async () =>
		Response.json(reply, { status, headers: { 'x-request-id': 'fixture' } });

describe('Studio pricing and deployment compatibility', () => {
	test('each stage has one server-selected model and version', () => {
		expect(jobVersion({ production: {} })).toBe(PREVIOUS_VERSION);
		expect(jobVersion({ production: { harnessVersion: HARNESS_VERSION } })).toBe(HARNESS_VERSION);
		expect(() => jobVersion({ production: { harnessVersion: 'unrecognized' } })).toThrow();
		expect(studioRoute('plan').model).toBe(LUNA);
		expect(studioRoute('audit').model).toBe(TERRA);
		expect(studioRoute('draft').model).toBe(SOL);
		for (const stage of [
			'review',
			'review_repair',
			'draft',
			'coverage',
			'audit',
			'grounding',
			'plan'
		] as const)
			expect(studioRoute(stage).model).not.toBe(ASTRA);
		expect(() => studioRoute('probe')).toThrow();
		expect(runBudget(60)).toBe(2.87);
		expect(unitPrice(0.99 / 60)).toBe('1.7¢');
		expect(unitPrice(0.0002)).toBe('<0.1¢');
		expect(unitPrice(1.05)).toBe('$1.05');
	});

	test('reads, writes, fresh inputs and hidden reasoning are each billed once', () => {
		const result = measureOpenAIUsage(SOL, usage);
		expect(result).toMatchObject({
			inputTokens: 3000,
			outputTokens: 1500,
			cachedInputTokens: 1000,
			cacheWriteTokens: 500,
			reasoningTokens: 450,
			costEstimated: true
		});
		expect(result.costUsd).toBeCloseTo((1500 * 2 + 1000 * 0.1 + 500 * 2.5 + 1500 * 10) / 1e6, 10);
		expect(estimateOpenAICost(LUNA, { inputTokens: 10000, outputTokens: 2000 })).toBeCloseTo(
			0.002,
			10
		);
		expect(estimateOpenAICost(TERRA, { inputTokens: 272000, outputTokens: 1000 })).toBeCloseTo(
			0.277,
			10
		);
		expect(estimateOpenAICost(TERRA, { inputTokens: 272001, outputTokens: 1000 })).toBeCloseTo(
			0.551502,
			10
		);
		expect(
			estimateOpenAICost(ASTRA, {
				inputTokens: 300000,
				cachedInputTokens: 100000,
				cacheWriteTokens: 200000,
				outputTokens: 1000
			})
		).toBeCloseTo(4.14, 10);
	});
	test('refuses malformed usage instead of trusting a negative or implausible charge', () => {
		for (const raw of [
			undefined,
			{},
			{ ...usage, prompt_tokens: 1000 },
			{ ...usage, completion_tokens: 200 },
			{ ...usage, completion_tokens: -2 },
			{ prompt_tokens: 0, completion_tokens: 100 }
		])
			expect(() => measureOpenAIUsage(SOL, raw)).toThrow();
	});
});

describe('OpenAI request boundary', () => {
	test('one strict stateless request never forwards control fields from the prompt', async () => {
		let calls = 0;
		const result = await callOpenAI(
			{ ...request, metadata: { owner: 'private' } },
			'test-key',
			SOL,
			'low',
			async (url, init) => {
				calls++;
				expect(url).toBe('https://api.openai.com/v1/chat/completions');
				expect(init.redirect).toBe('error');
				const body = JSON.parse(String(init.body));
				expect(body).toMatchObject({
					model: SOL,
					store: false,
					reasoning_effort: 'low',
					service_tier: 'default',
					max_completion_tokens: 2000,
					response_format: {
						type: 'json_schema',
						json_schema: { strict: true, schema: { additionalProperties: false } }
					},
					prompt_cache_options: { mode: 'explicit', ttl: '30m' },
					messages: [
						{
							role: 'developer',
							content: [
								{
									type: 'text',
									text: request.system,
									prompt_cache_breakpoint: { mode: 'explicit' }
								}
							]
						},
						{ role: 'user', content: 'Lesson 1\nWhat follows?' }
					]
				});
				expect(body.messages[1]).toEqual({ role: 'user', content: 'Lesson 1\nWhat follows?' });
				expect(body.metadata).toBeUndefined();
				expect(body.tools).toBeUndefined();
				return fake(completion)();
			}
		);
		expect(calls).toBe(1);
		expect(result).toMatchObject({
			object: { answer: 12 },
			model: SOL,
			requestId: 'fixture',
			httpStatus: 200,
			finishReason: 'stop'
		});
	});
	test('charges unusable completions and never returns a partial object', async () => {
		for (const choice of [
			{ ...completion.choices[0], finish_reason: 'length' },
			{ finish_reason: 'stop', message: { refusal: 'private', content: '{}' } },
			{ finish_reason: 'stop', message: { content: '{"answer":"private"}' } }
		]) {
			const error = await failure({ ...completion, choices: [choice] });
			expect(error.usage.costUsd).toBe(measureOpenAIUsage(SOL, usage).costUsd);
			expect(error.usage.object).toBeNull();
		}
	});
	test('exposes no provider text and leaves unknown charges unresolved', async () => {
		for (const body of [
			{ ...completion, usage: undefined },
			{ ...completion, service_tier: 'fast' }
		]) {
			expect((await failure(body)).usage.costUsd).toBeUndefined();
		}
		const error = await failure({ error: { code: 'insufficient_quota', message: 'private' } }, 429);
		expect(error.usage.httpStatus).toBe(429);
		expect(error.message).toContain('billing limit');
		expect(error.usage.costUsd).toBeUndefined();
	});
	test('refuses a missing credential or an unsupported tool without sending', async () => {
		let sent = false;
		for (const key of ['', 'test-key']) {
			try {
				await callOpenAI(
					{ ...request, advisor: key ? CLAUDE_OPUS : undefined },
					key,
					SOL,
					'low',
					async () => {
						sent = true;
						return fake(completion)();
					}
				);
				throw Error('Expected local failure');
			} catch (e) {
				expect(e).toBeInstanceOf(QuestionProviderError);
			}
		}
		expect(sent).toBeFalse();
	});
});
async function failure(body: unknown, status = 200) {
	try {
		await callOpenAI(request, 'test-key', SOL, 'medium', fake(body, status));
	} catch (e) {
		if (!(e instanceof QuestionProviderError)) throw e;
		expect(e.message).not.toInclude('private');
		return e;
	}
	throw Error('Expected a failed completion.');
}
