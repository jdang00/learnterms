import { z } from 'zod/v4';
import { ASTRA, LUNA, SOL, TERRA, type OpenAIModel } from '../aiModels';
import { QuestionProviderError } from './provider';
import type { QualityCall, QualityCallResult } from './quality';

// Standard tier, per million, default 30-minute cache writes. No tools or media.
// https://developers.openai.com/api/docs/pricing
export const OPENAI_PRICING_DATE = '2026-12-13';
const rates = {
	[LUNA]: { input: 0.1, output: 0.5, read: 0.01 },
	[TERRA]: { input: 1, output: 5, read: 0.05 },
	[SOL]: { input: 2, output: 10, read: 0.1 },
	[ASTRA]: { input: 8, output: 40, read: 0.4 }
} satisfies Record<OpenAIModel, { input: number; output: number; read: number }>;

type Tokens = {
	inputTokens: number;
	outputTokens: number;
	cachedInputTokens?: number;
	cacheWriteTokens?: number;
};

export function estimateOpenAICost(model: OpenAIModel, usage: Tokens) {
	const {
		inputTokens: input,
		outputTokens: output,
		cachedInputTokens: read = 0,
		cacheWriteTokens: write = 0
	} = usage;
	const price = rates[model];
	const long = input > 272000;
	if (
		![input, output, read, write].every((n) => Number.isSafeInteger(n) && n >= 0) ||
		read + write > input
	)
		throw Error('Invalid OpenAI token usage.');
	const prompt =
		(input - read - write) * price.input + write * price.input * 1.25 + read * price.read;
	return (prompt * (long ? 2 : 1) + output * price.output * (long ? 1.5 : 1)) / 1e6;
}

const usageSchema = z.object({
	prompt_tokens: z.number().int().nonnegative(),
	completion_tokens: z.number().int().nonnegative(),
	prompt_tokens_details: z
		.object({
			cached_tokens: z.number().int().nonnegative().optional(),
			cache_write_tokens: z.number().int().nonnegative().optional()
		})
		.nullish(),
	completion_tokens_details: z
		.object({ reasoning_tokens: z.number().int().nonnegative().optional() })
		.nullish()
});

export function measureOpenAIUsage(model: OpenAIModel, raw: unknown) {
	const usage = usageSchema.parse(raw);
	if (
		!usage.prompt_tokens ||
		(usage.completion_tokens_details?.reasoning_tokens ?? 0) > usage.completion_tokens
	)
		throw Error('Invalid OpenAI token usage.');
	const tokens = {
		inputTokens: usage.prompt_tokens,
		outputTokens: usage.completion_tokens,
		reasoningTokens: usage.completion_tokens_details?.reasoning_tokens ?? 0,
		cachedInputTokens: usage.prompt_tokens_details?.cached_tokens ?? 0,
		cacheWriteTokens: usage.prompt_tokens_details?.cache_write_tokens ?? 0
	};
	return { ...tokens, costUsd: estimateOpenAICost(model, tokens), costEstimated: true };
}

export type OpenAIEffort = QualityCall['thinking'] | 'none';

/** One stateless request. Account for the whole response before checking the content,
 * even for refusals, truncation or invalid answers. Never log provider bodies. */
export async function callOpenAI(
	request: QualityCall,
	apiKey: string,
	model: OpenAIModel,
	effort: OpenAIEffort = request.thinking,
	send: (url: string, options: RequestInit) => Promise<Response> = fetch
): Promise<QualityCallResult> {
	const started = Date.now();
	let result: QualityCallResult = {
		object: null,
		model,
		latencyMs: 0,
		inputTokens: 0,
		outputTokens: 0,
		reasoningTokens: 0,
		finishReason: 'error'
	};
	let reason = 'OpenAI request failed.';
	try {
		if (!apiKey || request.advisor) {
			reason = 'Missing Studio credentials or invalid model configuration.';
			throw Error();
		}
		const schema = z.toJSONSchema(request.schema, { target: 'draft-7' });
		delete schema.$schema;
		const response = await send('https://api.openai.com/v1/chat/completions', {
			method: 'POST',
			redirect: 'error',
			headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
			signal: AbortSignal.timeout(Math.max(1, Math.floor(request.timeoutMs ?? 90000))),
			body: JSON.stringify({
				model,
				store: false,
				service_tier: 'default',
				reasoning_effort: effort,
				max_completion_tokens: request.maxOutputTokens,
				// Only the instructions are reusable. Keep changing readings and drafts
				// outside the prefix so they incur no automatic cache writes.
				prompt_cache_options: { mode: 'explicit', ttl: '30m' },
				messages: [
					{
						role: 'developer',
						content: [
							{ type: 'text', text: request.system, prompt_cache_breakpoint: { mode: 'explicit' } }
						]
					},
					{ role: 'user', content: [request.context, request.prompt].filter(Boolean).join('\n') }
				],
				response_format: {
					type: 'json_schema',
					json_schema: { name: 'studio_' + request.stage, strict: true, schema }
				}
			})
		});
		result.requestId = response.headers.get('x-request-id') ?? undefined;
		result.httpStatus = response.status;
		reason = 'OpenAI returned HTTP ' + response.status + '.';
		const body = await response.json();
		if (!response.ok) {
			const code = body?.error?.code;
			if (['insufficient_quota', 'billing_hard_limit_reached', 'billing_not_active'].includes(code))
				reason = 'OpenAI billing limit reached.';
			if (typeof code === 'string' && /^[a-z_]{2,64}$/.test(code)) reason += ' (' + code + ')';
			throw Error();
		}
		reason = 'OpenAI response missing usage.';
		result = {
			...result,
			...measureOpenAIUsage(model, body.usage),
			model: body.model ?? model,
			serviceTier: body.service_tier ?? 'default',
			responseId: body.id
		};
		if (result.serviceTier !== 'default') {
			reason = 'Unexpected OpenAI service tier.';
			result.costUsd = undefined;
			throw Error();
		}
		const choice = body.choices?.[0];
		result.finishReason = choice?.finish_reason ?? 'missing';
		reason = 'Incomplete OpenAI response.';
		if (result.finishReason !== 'stop' || choice.message?.refusal) throw Error();
		reason = 'OpenAI returned an invalid Studio response.';
		result.object = request.schema.parse(JSON.parse(choice.message.content));
		return { ...result, latencyMs: Date.now() - started };
	} catch (error) {
		if (error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name)) {
			result.finishReason = 'timeout';
			reason = 'Question generation stopped at its time budget.';
		}
		throw new QuestionProviderError(reason, { ...result, latencyMs: Date.now() - started });
	}
}
