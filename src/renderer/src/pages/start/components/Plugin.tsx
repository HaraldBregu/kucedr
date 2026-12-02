import React, { type ReactNode } from 'react';
import type { PluginInfo } from '@shared/plugin_types';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import PluginIcon from '../../settings/pages/plugins/PluginIcon';

type PluginProps = {
	readonly plugin: Pick<PluginInfo, 'icon' | 'iconDark'>;
	readonly title: string;
	readonly description?: string;
	readonly author?: string;
	readonly version?: string;
	readonly badge?: string;
	readonly error?: string;
	readonly action?: ReactNode;
};

export function Plugin({
	plugin,
	title,
	description,
	author,
	version,
	badge,
	error,
	action,
}: PluginProps): React.JSX.Element {
	const meta = [author, version && `v${version}`].filter(Boolean).join(' · ');
	return (
		<Card size="sm" className="border border-border shadow-xs ring-0 transition-colors hover:border-foreground/20">
			<CardHeader className="flex items-start gap-3">
				<div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/40 p-1.5">
					<PluginIcon plugin={plugin} className="size-full" />
				</div>
				<div className="min-w-0 flex-1">
					<div className="flex min-w-0 items-center gap-2">
						<CardTitle className="truncate leading-5">{title}</CardTitle>
						{badge ? <Badge variant="secondary">{badge}</Badge> : null}
					</div>
					{meta ? <p className="truncate text-xs text-muted-foreground">{meta}</p> : null}
					{description ? (
						<CardDescription className="mt-1.5 line-clamp-2">{description}</CardDescription>
					) : null}
					{error ? (
						<p role="alert" className="mt-1.5 text-xs text-destructive">
							{error}
						</p>
					) : null}
				</div>
				{action ? <div className="flex shrink-0 items-center gap-2 self-center">{action}</div> : null}
			</CardHeader>
		</Card>
	);
}
