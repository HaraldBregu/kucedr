import type { AuthenticationType, ModelLocation, PublicProvider } from './provider_types';

export type SpeechToTextApiType = 'batch' | 'stream';

export type ModelCapability =
	| 'llm'
	| 'research-chat'
	| 'speech-to-text'
	| 'text-to-speech'
	| 'realtime-voice'
	| 'text-to-image'
	| 'text-to-video'
	| 'text-to-audio'
	| 'embedding'
	| 'decision'
	| 'code-completion'
	| 'coding-agent';

export interface ModelInputChoice {
	readonly const: string | number;
	readonly title?: string;
	/** Top-level inputs cleared when this choice is selected. */
	readonly conflicts?: readonly string[];
}

export interface ModelInputSchema {
	readonly type?: 'string' | 'number' | 'integer' | 'boolean' | 'object' | 'array';
	readonly title?: string;
	readonly description?: string;
	readonly enum?: readonly (string | number)[];
	readonly oneOf?: readonly ModelInputChoice[];
	readonly minimum?: number;
	readonly maximum?: number;
	readonly default?: string | number | boolean;
	readonly properties?: Readonly<Record<string, ModelInputSchema>>;
	readonly items?: ModelInputSchema;
	readonly required?: boolean;
	readonly maxItems?: number;
	/** Object input: setting one property clears its siblings. */
	readonly exclusive?: boolean;
	/** Top-level inputs cleared when this input is set. */
	readonly conflicts?: readonly string[];
	/** Surfaces where this input is not offered. */
	readonly hidden?: readonly ('settings' | 'tool')[];
	/** Generic UI role this input drives. */
	readonly role?: 'aspect-ratio' | 'voice';
}

export interface ModelEffort {
	/** Dotted request path the resolved effort is written to. */
	readonly path: string;
	readonly map?: Readonly<Record<string, string>>;
	/** Deep-merged into the request when an effort is applied. */
	readonly set?: Readonly<Record<string, unknown>>;
	/** Deep-merged whenever the request carries reasoning fields. */
	readonly setWhenPresent?: Readonly<Record<string, unknown>>;
	/** Dotted request paths deleted before the effort is written. */
	readonly unset?: readonly string[];
	/** Send an effort only when the model declares it; never a prompt-derived one. */
	readonly strict?: boolean;
}

export interface ModelHarness {
	readonly package: string;
	readonly binary: string;
	readonly homeEnv?: string;
	readonly clearEnv?: readonly string[];
	readonly instructionFiles: readonly string[];
}

export interface PromptAttachmentRule {
	readonly kind: 'image' | 'document' | 'audio' | 'video';
	readonly mimeTypes: readonly string[];
	readonly extensions: readonly string[];
	readonly maxFiles?: number;
	readonly maxBytes?: number;
	readonly maxTotalBytes?: number;
}

export interface ModelPricingRates {
	/** USD per 1M text tokens. */
	readonly input?: number;
	readonly cachedInput?: number;
	readonly cacheWrite?: number;
	readonly output?: number;
	/** USD per 1M audio tokens. */
	readonly audioInput?: number;
	readonly cachedAudioInput?: number;
	readonly audioOutput?: number;
	/** USD per 1M image tokens. */
	readonly imageInput?: number;
	readonly cachedImageInput?: number;
	readonly imageOutput?: number;
	/** USD per 1M characters of input text. */
	readonly characters?: number;
	/** USD per minute of audio processed or connected. */
	readonly minute?: number;
	/** USD per second of generated video or audio. */
	readonly second?: number;
	/** USD per generated image. */
	readonly image?: number;
	/** USD per request. */
	readonly request?: number;
}

export const MODEL_PRICE_KEYS = [
	'input',
	'cachedInput',
	'cacheWrite',
	'output',
	'audioInput',
	'cachedAudioInput',
	'audioOutput',
	'imageInput',
	'cachedImageInput',
	'imageOutput',
	'characters',
	'minute',
	'second',
	'image',
	'request',
] as const satisfies readonly (keyof ModelPricingRates)[];

/** List prices in USD; token rates are per 1M tokens. */
export interface ModelPricing extends ModelPricingRates {
	/** Day the prices were read from `url`, as YYYY-MM-DD. */
	readonly date: string;
	readonly url?: string;
	/** Day the prices took effect, as YYYY-MM-DD; absent when they always applied. */
	readonly from?: string;
	/** Prices for the whole call when its input exceeds `inputTokens`. */
	readonly above?: ModelPricingRates & { readonly inputTokens: number };
	/** Prices in force before `from`. */
	readonly earlier?: readonly Omit<ModelPricing, 'earlier'>[];
}

/** The user's own USD per 1M token prices for one model, saved on `date`. */
export interface ModelPriceOverride extends Pick<ModelPricingRates, 'cachedInput' | 'cacheWrite'> {
	readonly input: number;
	readonly output: number;
	readonly date: string;
	readonly from?: string;
}

export interface ModelMetadata {
	readonly costUsdPath?: string;
	/** The response at `costUsdPath` comes from a gateway that bills on the provider's behalf. */
	readonly gateway?: boolean;
	readonly pricing?: ModelPricing;
	readonly description?: string;
	/** Official provider page that documents this service's request contract. */
	readonly documentationUrl: string;
	/** Whether the catalog model has an externally documented request contract. */
	readonly documentationStatus?: 'verified' | 'unverified';
	/** Provider-documented total input plus output context window. */
	readonly contextWindow?: number;
	readonly maxInputTokens?: number;
	readonly contextWindowDocumentationUrl?: string;
	/** Provider-recommended output limit when the user has not configured one. */
	readonly defaultOutputTokens?: number;
	readonly outputTokensField?: 'max_tokens' | 'max_completion_tokens';
	/** Native prompt attachments accepted by this exact model. */
	readonly promptAttachments?: readonly PromptAttachmentRule[];
	/** API request fields supported by this exact service or model. */
	readonly inputs: Readonly<Record<string, ModelInputSchema>>;
	readonly discoveryInputs?: Readonly<Record<string, ModelInputSchema>>;
	/** Wire protocol id that selects the adapter for this model. */
	readonly protocol?: string;
	readonly operations?: Readonly<Record<string, {
		readonly endpoint: string;
		readonly description: string;
		readonly inputSchema: Readonly<Record<string, unknown>>;
	}>>;
	/** WebSocket endpoint for socket protocols; `{key}` is filled from request options. */
	readonly socketUrl?: string;
	/** Request values merged under the user's options. */
	readonly requestDefaults?: Readonly<Record<string, unknown>>;
	readonly unsupportedOptions?: readonly string[];
	readonly keepLess?: Readonly<Record<string, unknown>>;
	/** Stored provider base URLs this model accepts. */
	readonly baseUrlRule?: { readonly pattern: string; readonly example?: string };
	readonly loadedContext?: { readonly runningPath: string; readonly parametersPath: string };
	readonly effort?: ModelEffort;
	readonly cache?: ModelCache;
	readonly clampEffort?: boolean;
	readonly dsml?: boolean;
	readonly reasoningContent?: 'roundtrip';
	/** Chat: content-part type used for PDF attachments. */
	readonly documentPart?: string;
	/** Submit path relative to url; `{model}` is the wire model id. */
	readonly endpoint?: string;
	/** Model id sent on the wire when it differs from the manifest id. */
	readonly apiModelId?: string;
	/** Wire name of the prompt field. */
	readonly promptField?: string;
	/** Instruction prefixes; `{text}` is replaced by the input text. */
	readonly inputTemplates?: { readonly query?: string; readonly document?: string };
	/** Embedding: requests the provider accepts at the same time while indexing. */
	readonly concurrency?: number;
	readonly harness?: ModelHarness;
	readonly families?: readonly ModelFamily[];
}

export interface ModelCache {
	readonly readTokens?: readonly string[];
	readonly writeTokens?: readonly string[];
	readonly sessionKey?: string;
	readonly sessionHeader?: string;
	readonly breakpoints?: readonly 'system'[];
	readonly deferTools?: boolean;
}

export interface ModelFamily {
	readonly match: string;
	readonly metadata: Partial<ModelMetadata>;
}

export interface ProviderModel {
	readonly discovered?: boolean;
	/** Discovered models: the capability they serve; chat when absent. */
	readonly type?: ModelCapability;
	readonly id: string;
	readonly name: string;
	/** Speech-to-text only: transcription APIs this model supports. */
	readonly apiTypes?: readonly SpeechToTextApiType[];
	/** Speech-to-text only: model streams transcripts in realtime. */
	readonly realtime?: boolean;
	/** Provider-documented, model-specific input controls. */
	readonly metadata?: ModelMetadata;
}

export type ModelCatalog = Readonly<Record<string, readonly ProviderModel[]>>;

/** A model flattened together with the provider that serves it. */
export interface CatalogModel extends ProviderModel {
	readonly type: ModelCapability;
	readonly location: ModelLocation;
	readonly authentication?: AuthenticationType;
	/** Base URL of the API serving this model. */
	readonly url?: string;
	readonly provider: PublicProvider;
	/** Realtime audio input sample rate, from the provider entry. */
	readonly sampleRate?: number;
	/** The provider is the default choice for this capability. */
	readonly default?: boolean;
}

export function cloneModels(models: readonly ProviderModel[] | undefined): ProviderModel[] {
	return (models ?? []).map((model) => ({ ...model }));
}
