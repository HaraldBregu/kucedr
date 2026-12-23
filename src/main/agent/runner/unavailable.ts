import { phrase } from '../../phrase';

export function modelUnavailable(providerId: string | undefined, modelId: string | undefined): Error {
	return new Error(
		providerId && modelId
			? phrase('providerMissing', { providerId })
			: phrase('agentNeedsModel')
	);
}
