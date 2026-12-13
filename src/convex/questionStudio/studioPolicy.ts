import { LUNA, SOL, TERRA, type OpenAIModel } from '../aiModels';
import type { QualityCall, ThinkingLevel } from './quality';

export type StudioRoute = { model: OpenAIModel; effort: ThinkingLevel };

/** The live workflow owns these choices. A prompt, browser or provider cannot
 * request a more expensive tier or fall through to another provider. */
export function studioRoute(stage: QualityCall['stage']): StudioRoute {
	switch (stage) {
		case 'draft':
			return { model: SOL, effort: 'medium' };
		case 'audit':
			return { model: TERRA, effort: 'low' };
		case 'grounding':
			return { model: SOL, effort: 'low' };
		case 'coverage':
			return { model: TERRA, effort: 'low' };
		case 'plan':
			return { model: LUNA, effort: 'low' };
		case 'review':
		case 'review_repair':
			return { model: SOL, effort: 'medium' };
		default:
			throw Error('Unexpected Studio generation stage.');
	}
}
