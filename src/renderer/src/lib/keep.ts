export async function keepLessAvailable(): Promise<boolean> {
	const [models, providers] = await Promise.all([
		window.app.models(),
		window.provider.getModelProviders(),
	]);
	return (
		models.some((model) => model.type === 'llm' && Boolean(model.metadata?.keepLess)) ||
		providers.some((provider) => Boolean(provider.discoveryMetadata?.keepLess))
	);
}
