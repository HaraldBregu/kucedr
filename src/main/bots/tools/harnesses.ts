import type { CodingSessions } from '../../coding/background';

// The coding agents a bot can run on in place of a model: the signed-in ones among ids, each with the models it can run.
export async function harnesses(
	ids: readonly string[],
	coding?: Pick<CodingSessions, 'agents' | 'check' | 'models'>
): Promise<{ id: string; name: string; models: { id: string; name: string }[] }[]> {
	if (!coding) return [];
	const wanted = new Set(ids);
	await Promise.all([...wanted].map((id) => coding.check(id)));
	const signedIn = coding.agents().filter(({ name }) => wanted.has(name));
	return Promise.all(
		signedIn.map(async ({ name, title }) => ({ id: name, name: title, models: await coding.models(name).catch(() => []) }))
	);
}
