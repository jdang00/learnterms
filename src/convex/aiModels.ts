// Every AI model ID lives here, so switching models is a one-line change.

export const CLAUDE_HAIKU = 'claude-haiku-5-5';
export const CLAUDE_SONNET = 'claude-sonnet-5-5';
export const CLAUDE_OPUS = 'claude-opus-5-5';
export const claudeModels = [CLAUDE_HAIKU, CLAUDE_SONNET, CLAUDE_OPUS] as const;
export type ClaudeModel = (typeof claudeModels)[number];

// Studio v37 uses Haiku for planning and cross-question checks, Opus to write,
// and Sonnet for blind solutions and source verification. See the December scale
// benchmark. Older evaluation paths still use the original stage keys.
export const STAGE_MODELS = {
	leanDraft: CLAUDE_OPUS,
	draft: CLAUDE_SONNET,
	review: CLAUDE_OPUS,
	scenarioReview: CLAUDE_OPUS,
	planning: CLAUDE_HAIKU,
	freeResponse: CLAUDE_HAIKU,
	emoji: CLAUDE_HAIKU,
	ragChat: CLAUDE_HAIKU,
	// AI assist in the question editor: options and rationale for a curator's own question.
	assist: CLAUDE_SONNET
} as const satisfies Record<string, ClaudeModel>;

// Anthropic has no embeddings; these stay on OpenRouter so existing RAG indexes remain valid.
export const EMBEDDING_MODEL = 'openai/text-embedding-3-large';
export const EMBEDDING_DIMENSION = 3072;

// Studio v38. Keep the evaluator separate from the runtime model choices.
export const LUNA = 'gpt-6-luna';
export const TERRA = 'gpt-6.1-terra';
export const SOL = 'gpt-6.2-sol';
export const ASTRA = 'gpt-6.3-astra';
export const openAIModels = [LUNA, TERRA, SOL, ASTRA] as const;
export type OpenAIModel = (typeof openAIModels)[number];
