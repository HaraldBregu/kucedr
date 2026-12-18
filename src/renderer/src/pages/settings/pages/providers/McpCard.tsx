import React, { useEffect, useState } from 'react';
import type { McpData } from '@shared/mcp_types';
import type { CatalogService } from '@shared/provider_types';
import { ProviderAvatar } from '@/components/provider-avatar';
import { CustomMcpCard } from '../mcp/components/CustomMcpCard';

function manifestMcp(service: CatalogService): McpData {
	return {
		type: 'http',
		name: service.name,
		url: service.url ?? '',
		enabled: true,
	};
}

export function McpCard({ service }: { readonly service: CatalogService }): React.JSX.Element {
	const [server, setServer] = useState<McpData | null>(null);

	useEffect(() => {
		let cancelled = false;
		void window.mcp.list().then((servers) => {
			if (!cancelled) setServer(servers[service.id] ?? null);
		});
		return () => {
			cancelled = true;
		};
	}, [service.id]);

	return (
		<CustomMcpCard
			id={service.id}
			entry={server ?? manifestMcp(service)}
			icon={
				<ProviderAvatar
					providerId={service.id}
					name={service.name}
					className="size-5 rounded-none border-0 bg-transparent p-0"
					iconDarkUrl={service.iconDarkUrl}
					iconLightUrl={service.iconLightUrl}
				/>
			}
		/>
	);
}
