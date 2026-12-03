export async function isSetupComplete(): Promise<boolean> {
	const [providerId, modelId] = await Promise.all([
		window.models.text.getProviderId(),
		window.agent.getModelId(),
	]);
	return Boolean(providerId && modelId);
}
