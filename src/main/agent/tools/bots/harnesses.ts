import type { CodingSessions } from '../../../coding/background';

// The coding agents a bot can run on in place of a model: the signed-in ones, each with the models it can run.
export async function harnesses(
	coding?: Pick<CodingSessions, 'agents' | 'models'>
): Promise<{ id: string; name: string; models: { id: string; name: string }[] }[]> {
	if (!coding) return [];
	return Promise.all(
		coding.agents().map(async ({ name, title }) => ({ id: name, name: title, models: await coding.models(name).catch(() => []) }))
	);
}
