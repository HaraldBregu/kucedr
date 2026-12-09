import { discoveryModel, findModel } from '../../../models';

export function local(providerId: string, modelId: string): boolean {
	return (
		(findModel(providerId, 'llm', modelId) ?? discoveryModel(providerId, 'llm'))?.location === 'local'
	);
}
