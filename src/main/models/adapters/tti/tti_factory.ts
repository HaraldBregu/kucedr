import { IMAGE_PROTOCOLS } from './tti_protocols';
import { ImageProviderUnsupportedError } from './tti_errors';
import type { ImageAdapter, ImageProviderSpec } from './tti_types';
import { phrase } from '../../../phrase';

export function buildImageAdapter(
	protocol: string | undefined,
	modelName: string,
	spec: ImageProviderSpec
): ImageAdapter {
	const create =
		protocol && Object.hasOwn(IMAGE_PROTOCOLS, protocol) ? IMAGE_PROTOCOLS[protocol] : undefined;
	if (!create) {
		throw new ImageProviderUnsupportedError(
			phrase('noProtocolNamed', { name: modelName, name2: spec.name })
		);
	}
	return create(spec);
}
