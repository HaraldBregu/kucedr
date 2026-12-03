import type { ModelMetadata } from '../../shared/model_types';

export async function loadedContextWindow(
	baseURL: string,
	paths: NonNullable<ModelMetadata['loadedContext']>,
	modelId: string
): Promise<number | undefined> {
	try {
		const origin = new URL(baseURL).origin;
		const running = new URL(paths.runningPath, baseURL);
		const parameters = new URL(paths.parametersPath, baseURL);
		if (running.origin !== origin || parameters.origin !== origin) return undefined;
		const response = await fetch(running, { signal: AbortSignal.timeout(2_000) });
		if (response.ok) {
			const body = (await response.json()) as {
				models?: { name?: string; model?: string; context_length?: number }[];
			};
			const loaded = body.models?.find((model) =>
				[model.name, model.model].some((id) => id === modelId || id === `${modelId}:latest`)
			);
			if (typeof loaded?.context_length === 'number' && loaded.context_length > 0)
				return loaded.context_length;
		}
		const details = await fetch(parameters, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ model: modelId }),
			signal: AbortSignal.timeout(2_000),
		});
		if (!details.ok) return undefined;
		const parameter = ((await details.json()) as { parameters?: string }).parameters?.match(
			/(?:^|\n)num_ctx\s+(\d+)/
		)?.[1];
		return parameter && Number(parameter) > 0 ? Number(parameter) : undefined;
	} catch {
		return undefined;
	}
}
