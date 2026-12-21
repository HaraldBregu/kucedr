import type { ReactElement } from 'react';
import type { CodingHarnessInfo } from '@shared/coding_types';
import { ProviderAvatar } from '@/components/provider-avatar';

export function ProgramIcon({ program, agents }: { readonly program: string; readonly agents: readonly CodingHarnessInfo[] }): ReactElement {
	const agent = agents.find((item) => item.id === program);
	return <ProviderAvatar providerId={program} name={agent?.name ?? program} iconLightUrl={agent?.icon} iconDarkUrl={agent?.iconDark ?? agent?.icon} className="size-5 p-0.5" />;
}
