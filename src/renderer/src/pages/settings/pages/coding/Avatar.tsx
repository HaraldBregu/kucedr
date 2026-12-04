import React from 'react';
import type { CodingHarnessInfo } from '@shared/coding_types';
import { ProviderAvatar } from '@/components/provider-avatar';

export function CodingAvatar({ harness }: { readonly harness: CodingHarnessInfo }): React.JSX.Element {
	return (
		<ProviderAvatar
			providerId={harness.id}
			name={harness.name}
			iconLightUrl={harness.icon}
			iconDarkUrl={harness.iconDark ?? harness.icon}
		/>
	);
}
