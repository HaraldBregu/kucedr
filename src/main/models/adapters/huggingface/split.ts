/** Splits request options into the SDK's inference `provider` and the task `parameters`. */
export function splitOptions(options: Record<string, unknown> | undefined): {
	provider: string;
	parameters: Record<string, unknown>;
} {
	const { provider, ...parameters } = options ?? {};
	return { provider: typeof provider === 'string' && provider ? provider : 'auto', parameters };
}
