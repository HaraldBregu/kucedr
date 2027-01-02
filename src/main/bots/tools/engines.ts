import type { z } from 'zod';
import { CUSTOM_PROVIDER_ID } from '../../../shared/providers/custom';
import type { CodingSessions } from '../../coding/background';
import { codingHarnesses } from '../../coding/harnesses';
import { findModel, providerModels } from '../../models';
import { metadata } from '../../models/adapters/llm/metadata';
import { harnesses } from './harnesses';
import type { botProperties, taskProperties } from './manage';

// What a call names to answer for a bot: its model, and per task, or for the task of a send, a model or a coding agent.
interface Given {
	readonly properties: Pick<z.infer<typeof botProperties>, 'model' | 'transcription'> & {
		readonly tasks?: readonly Pick<z.infer<typeof taskProperties>, 'id' | 'harness' | 'model'>[];
	};
}

export async function checkEngines(action: string, coding: Pick<CodingSessions, 'agents' | 'check' | 'models'> | undefined, given: readonly Given[]): Promise<void> {
	for (const { properties } of given) {
		for (const model of [properties.model, ...(properties.tasks ?? []).map((task) => task.model)]) {
			if (!model || model.providerId === CUSTOM_PROVIDER_ID || metadata(model.providerId, model.modelId)?.protocol) continue;
			const models = providerModels(model.providerId, 'llm').map(({ id }) => id);
			throw new Error(`${action}: ${models.length ? `${model.providerId} has no model "${model.modelId}". Its models: ${models.join(', ')}.` : `no model provider with the id "${model.providerId}" is installed.`}`);
		}
		const { transcription } = properties;
		if (transcription && !findModel(transcription.providerId, 'speech-to-text', transcription.modelId))
			throw new Error(`${action}: ${transcription.providerId} has no speech-to-text model "${transcription.modelId}".`);
	}
	const picked = given.flatMap(({ properties: { tasks = [] } }) => tasks.flatMap((task) => (task.harness ? [{ ...task.harness, kept: task.id !== undefined }] : [])));
	if (!picked.length) return;
	const known = await harnesses(picked.map(({ id }) => id), coding);
	for (const { id, modelId, kept } of picked) {
		const found = known.find((item) => item.id === id);
		if (!found) {
			const all = codingHarnesses().map((entry) => entry.info.id);
			if (!all.includes(id)) throw new Error(`${action}: no coding agent has the id "${id}". Coding agents: ${all.join(', ')}.`);
			if (kept) continue;
			throw new Error(`${action}: ${id} is not signed in. Ask the user to sign in under Settings > Coding, or use another coding agent or the bot's model.`);
		}
		if (modelId && found.models.length && !found.models.some((model) => model.id === modelId))
			throw new Error(`${action}: ${found.name} has no model "${modelId}". Its models: ${found.models.map((model) => model.id).join(', ')}.`);
	}
}
