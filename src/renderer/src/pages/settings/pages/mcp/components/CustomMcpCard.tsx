import React from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Pencil, PlugZap } from '@kucedr/icons';
import type { McpData } from '@shared/mcp_types';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardHeader, CardTitle } from '@/components/ui/card';

export function CustomMcpCard({
	id,
	entry,
	icon,
}: {
	readonly id: string;
	readonly entry: McpData;
	readonly icon?: React.ReactNode;
}): React.JSX.Element {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const description = entry.type === 'http' ? entry.url : entry.command;

	return (
		<Card size="sm" className="py-4!">
			<CardHeader className="items-center px-4!">
				<div className="flex min-w-0 flex-1 items-center gap-2.5">
					<div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted/50 text-muted-foreground [&>svg]:size-4.5">
						{icon ?? <PlugZap className="size-5" aria-hidden="true" />}
					</div>
					<div className="min-w-0">
						<CardTitle className="truncate">{entry.name ?? id}</CardTitle>
						<p className="truncate font-mono text-xs text-muted-foreground">{description}</p>
					</div>
				</div>
				<CardAction className="flex items-center gap-1">
					<Button
						variant="ghost"
						size="icon-sm"
						aria-label={t('settings.mcp.editNamed', { name: entry.name ?? id, defaultValue: 'Edit {{name}}' })}
						onClick={() => navigate(`/settings/mcp/${encodeURIComponent(id)}`)}
					>
						<Pencil className="size-3" />
					</Button>
				</CardAction>
			</CardHeader>
		</Card>
	);
}
