export function modelUnavailable(providerId: string | undefined, modelId: string | undefined): Error {
	return new Error(
		providerId && modelId
			? `The model provider "${providerId}" is not installed or has no API key. Choose another model.`
			: 'Agent requires a configured provider and model.'
	);
}
