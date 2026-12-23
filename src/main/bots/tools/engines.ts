import type { z } from 'zod';
import { CUSTOM_PROVIDER_ID } from '../../../shared/providers/custom';
import type { CodingSessions } from '../../coding/background';
import { codingHarnesses } from '../../coding/harnesses';
import { findModel, providerModels } from '../../models';
import { metadata } from '../../models/adapters/llm/metadata';
import { currentWorkspace } from '../../workspaces/current';
import { workspaceBots } from '../workspace';
import { harnesses } from './harnesses';
import type { botProperties, taskProperties } from './manage';

interface Given {
	readonly name?: string;
	readonly properties: Pick<z.infer<typeof botProperties>, 'harness' | 'model' | 'transcription'> & {
		readonly tasks?: readonly Pick<z.infer<typeof taskProperties>, 'harness' | 'model'>[];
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
	const bots = workspaceBots(currentWorkspace().id);
	const picked = given.flatMap(({ name, properties: { harness, tasks = [] } }) => {
		const terminal = (harness ?? bots.find((bot) => bot.name.toLowerCase() === name?.toLowerCase())?.harness)?.terminal;
		return [
			...(harness ? [{ harness, terminal, own: true }] : []),
			...tasks.flatMap((task) => (task.harness ? [{ harness: task.harness as NonNullable<Given['properties']['harness']>, terminal, own: false }] : [])),
		];
	});
	if (!picked.length) return;
	// One whose last check failed counts as signed out until it is checked again.
	const absent = new Set(picked.map(({ harness }) => harness.id).filter((id) => !coding?.agents().some((agent) => agent.name === id)));
	await Promise.all([...absent].map((id) => coding?.check(id)));
	const known = await harnesses(coding);
	for (const { harness, terminal, own } of picked) {
		const { id, modelId } = harness;
		const found = known.find((item) => item.id === id);
		if (!found) {
			const all = codingHarnesses().map((entry) => entry.info.id);
			if (!all.includes(id)) throw new Error(`${action}: no coding agent has the id "${id}". Coding agents: ${all.join(', ')}.`);
			// A bot on a coding agent that is not signed in runs in its terminal, where the user signs in with the agent's own program.
			if (own) harness.terminal = true;
			continue;
		}
		// With no models listed the agent could not be asked for them, so nothing speaks against the one given.
		if (modelId && found.models.length && !(terminal && id === 'claude') && !found.models.some((model) => model.id === modelId))
			throw new Error(`${action}: ${found.name} has no model "${modelId}". Its models: ${found.models.map((model) => model.id).join(', ')}.`);
	}
}
