import type { PublicProvider } from '../../../../shared';
import type { AuthenticationType, ProviderBaseUrlSetting } from '@shared/provider_types';
import type { Model } from '@/lib/compat';

export type ProviderOption = {
	label: string;
	value: string;
};

export type ProviderSetupEntry = {
	providerId: string;
	apiKey: string;
	apiKeySaved: boolean;
	apiKeyHint?: string;
	editing: boolean;
	baseUrl?: string;
	savedBaseUrl?: string;
};

export type ProviderCatalogItem = {
	id: string;
	name: string;
	capabilities: string;
	supported: boolean;
	apiConfigurationUrl?: string;
	iconDarkUrl?: string;
	iconLightUrl?: string;
	order?: number;
	baseUrlSetting?: ProviderBaseUrlSetting;
	authentication?: AuthenticationType;
};

export type ProviderModelGroup = {
	provider: PublicProvider;
	models: Model[];
};

export type ModelServiceId =
	| 'assistant'
	| 'tasks'
	| 'voice'
	| 'transcription'
	| 'image'
	| 'video'
	| 'audio';

export type ModelServiceSelection = {
	providerId: string;
	modelId: string;
};

export type ModelServiceDefinition = {
	id: ModelServiceId;
	title: string;
	description: string;
	saveOnChange?: boolean;
	getSelection: () => Promise<ModelServiceSelection | undefined>;
	loadModelGroups: () => Promise<ProviderModelGroup[]>;
	saveSelection: (provider: PublicProvider, model: Model) => Promise<boolean>;
};

export type ModelServiceState = {
	providerId: string;
	modelId: string;
	localModelId?: string;
	modelGroups: ProviderModelGroup[];
};

export type ModelServiceStateMap = Record<ModelServiceId, ModelServiceState>;

export type SetupStep = 'modelProvider' | 'chat' | 'extras' | 'permissions';

export type OnboardingStep = 'landing' | 'auth' | SetupStep;
