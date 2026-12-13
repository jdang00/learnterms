import { env } from '../_generated/server';
import { callOpenAI, estimateOpenAICost, OPENAI_PRICING_DATE } from './openAI';
import { studioRoute } from './studioPolicy';
import { internal } from '../_generated/api';
import type { ActionCtx } from '../_generated/server';
import type { Id } from '../_generated/dataModel';
import { STAGE_MODELS } from '../aiModels';
import {
	callQualityModel,
	estimateClaudeCost,
	PRICING_DATE,
	QuestionProviderError
} from './provider';
import type { QualityCaller, QualityCallResult } from './quality';
import { HARNESS_VERSION, PREVIOUS_VERSION } from './version';
import { estimateQualityInputTokens } from './tokenEstimate';
import { retryConflict } from './retry';
import { captureTelemetry } from './runtime';

export function meteredCaller(
	ctx: ActionCtx,
	args: {
		jobId: Id<'questionStudioJobs'>;
		clerkUserId: string;
		deadline: number;
		workerIndex: number;
		harnessVersion: typeof HARNESS_VERSION | typeof PREVIOUS_VERSION;
	}
): QualityCaller {
	return async (request) => {
		const { jobId, clerkUserId: userId, deadline, workerIndex } = args;
		const started = Date.now();
		const input = estimateQualityInputTokens(request);
		const allowance = input + request.maxOutputTokens;
		if (args.harnessVersion !== HARNESS_VERSION && args.harnessVersion !== PREVIOUS_VERSION)
			throw Error('Unknown Studio version.');
		const route = args.harnessVersion === HARNESS_VERSION ? studioRoute(request.stage) : null;
		const model = route?.model ?? request.model ?? STAGE_MODELS.leanDraft;
		const maxCost = route
			? estimateOpenAICost(route.model, {
					inputTokens: input,
					cacheWriteTokens: input,
					outputTokens: request.maxOutputTokens
				})
			: estimateClaudeCost(model, { input: 0, cacheWrite: input, output: request.maxOutputTokens });
		while (true) {
			if (Date.now() > deadline - 4000) throw Error('Run time limit reached.');
			const limited = await retryConflict(() =>
				ctx.runMutation(internal.questionStudio.tokenBudget.reserveGenerationTokens, {
					userId,
					jobId,
					maxCost,
					allowance,
					waitForCapacity: true
				})
			);
			if (!limited) break;
			if (limited.stopped) throw Error('Model provider or run cost limit reached.');
			if (Date.now() - started > 75000)
				throw Error('Token budget busy. Retry after capacity refills.');
			await new Promise((resolve) =>
				setTimeout(resolve, Math.min(3000, Math.max(400, limited.retryAfter)))
			);
		}
		const waitMs = Date.now() - started;
		let res: QualityCallResult;
		let failure: QuestionProviderError | undefined;
		try {
			const timed = {
				...request,
				timeoutMs: Math.min(90000, Math.max(1, deadline - Date.now() - 2500))
			};
			res = route
				? await callOpenAI(timed, env.OPENAI_API_KEY ?? '', route.model, route.effort)
				: await callQualityModel(
						{ ...timed, model: request.model ?? STAGE_MODELS.leanDraft },
						process.env.ANTHROPIC_API_KEY!
					);
		} catch (error) {
			if (!(error instanceof QuestionProviderError)) throw error;
			failure = error;
			res = error.usage;
		}
		const actualTokens = res.inputTokens - (res.cachedInputTokens ?? 0) + res.outputTokens;
		// Unknown usage (e.g. a timed-out response) keeps the reservation until the run ends.
		await retryConflict(() =>
			ctx.runMutation(internal.questionStudio.jobUpdates.recordGenerationUsage, {
				jobId,
				stage: request.stage,
				failed: !!failure,
				inputTokens: res.inputTokens,
				outputTokens: res.outputTokens,
				reasoningTokens: res.reasoningTokens,
				cachedInputTokens: res.cachedInputTokens,
				cacheWriteTokens: res.cacheWriteTokens,
				costUsd: res.costUsd,
				costEstimated: res.costEstimated,
				releaseUsd:
					res.costUsd !== undefined ||
					res.httpStatus === 429 ||
					(!!route && [400, 401, 402, 403, 404, 422].includes(res.httpStatus ?? 0))
						? maxCost
						: undefined,
				latencyMs: res.latencyMs,
				waitMs,
				providerBlocked:
					!!failure &&
					([401, 402, 403].includes(res.httpStatus ?? 0) ||
						/credit balance|billing/i.test(failure.message) ||
						(!!route && [400, 404, 422].includes(res.httpStatus ?? 0)))
			})
		);
		if (actualTokens > 0 || res.httpStatus === 429)
			await retryConflict(() =>
				ctx.runMutation(internal.questionStudio.tokenBudget.settleGenerationTokens, {
					jobId,
					userId,
					allowance,
					actualTokens
				})
			);
		const span = res.responseId ?? jobId + ':' + workerIndex + ':' + request.stage + ':' + started;
		await captureTelemetry(ctx, {
			event: '$ai_generation',
			distinctId: userId,
			properties: {
				ai_trace_id: String(jobId),
				ai_session_id: null,
				ai_span_id: span,
				ai_generation_id: span,
				ai_parent_id: String(jobId),
				ai_span_name: 'Question Studio ' + request.stage,
				ai_model: res.model,
				requested_model: model,
				ai_provider: route ? 'openai' : 'anthropic',
				ai_service_tier: res.serviceTier,
				ai_input_tokens: res.inputTokens,
				ai_output_tokens: res.outputTokens,
				ai_cache_read_input_tokens: res.cachedInputTokens ?? 0,
				ai_cache_creation_input_tokens: res.cacheWriteTokens ?? 0,
				ai_total_cost_usd: res.costUsd ?? null,
				cost_estimated: res.costEstimated ?? false,
				cost_unknown: res.costUsd === undefined,
				pricing_date: route ? OPENAI_PRICING_DATE : PRICING_DATE,
				reservation_wait_ms: waitMs,
				estimated_input_tokens: input,
				reserved_tokens: allowance,
				ai_latency: res.latencyMs / 1000,
				ai_is_error: !!failure,
				ai_http_status: res.httpStatus,
				provider_request_id: res.requestId,
				provider_response_id: res.responseId,
				finish_reason: res.finishReason,
				reasoning_tokens: res.reasoningTokens,
				stage: request.stage,
				thinking: route?.effort ?? request.thinking,
				pipeline: 'verified',
				harness_version: args.harnessVersion,
				job_id: jobId,
				worker_index: workerIndex
			}
		});
		if (failure) throw failure;
		return res;
	};
}
