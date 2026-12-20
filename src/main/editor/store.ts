import { openStore } from '../shared/open_store';
import { getModelId, getProviderId } from '../agent/agent_store';
import { settingsLocation } from '../shared/settings_location';

type WorkspaceModel = { providerId: string; modelId: string };

type WorkspaceModelOptions = Record<string, Record<string, string>>;

const store = openStore<{ model?: WorkspaceModel; imageModel?: WorkspaceModel; voiceModel?: WorkspaceModel; modelOptions?: WorkspaceModelOptions }>({
	name: 'editor',
	cwd: settingsLocation(),
});

export function getWorkspaceModel(): WorkspaceModel {
	const saved = store.get('model');
	if (saved) return saved;
	const model = { providerId: getProviderId() ?? '', modelId: getModelId() ?? '' };
	if (model.providerId && model.modelId) store.set('model', model);
	return model;
}

export function setWorkspaceModel(model: WorkspaceModel): void {
	if (typeof model?.providerId !== 'string' || typeof model?.modelId !== 'string' || !model.providerId.trim() || !model.modelId.trim()) throw new Error('Invalid workspace model.');
	store.set('model', { providerId: model.providerId.trim(), modelId: model.modelId.trim() });
}

export function getWorkspaceImageModel(): WorkspaceModel {
	return store.get('imageModel') ?? { providerId: '', modelId: '' };
}

export function setWorkspaceImageModel(model: WorkspaceModel): void {
	if (typeof model?.providerId !== 'string' || typeof model?.modelId !== 'string' || !model.providerId.trim() || !model.modelId.trim()) throw new Error('Invalid workspace image model.');
	store.set('imageModel', { providerId: model.providerId.trim(), modelId: model.modelId.trim() });
}

export function getWorkspaceVoiceModel(): WorkspaceModel {
	return store.get('voiceModel') ?? { providerId: '', modelId: '' };
}

export function setWorkspaceVoiceModel(model: WorkspaceModel): void {
	if (typeof model?.providerId !== 'string' || typeof model?.modelId !== 'string' || !model.providerId.trim() || !model.modelId.trim()) throw new Error('Invalid workspace voice model.');
	store.set('voiceModel', { providerId: model.providerId.trim(), modelId: model.modelId.trim() });
}

export function getWorkspaceModelOptions(): WorkspaceModelOptions {
	return store.get('modelOptions') ?? {};
}

export function setWorkspaceModelOption(option: { key: string; name: string; value: string }): void {
	if (typeof option?.key !== 'string' || typeof option?.name !== 'string' || typeof option?.value !== 'string' || !option.key || !option.name || !option.value) throw new Error('Invalid workspace model option.');
	const options = getWorkspaceModelOptions();
	store.set('modelOptions', { ...options, [option.key]: { ...options[option.key], [option.name]: option.value } });
}
