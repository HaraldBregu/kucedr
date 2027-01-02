import React from 'react';
import { LoaderCircle, Tag, User } from '@kucedr/icons';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { AvailablePlugin } from '@shared/plugin_types';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import PluginIcon from './PluginIcon';

export default function Available({
	plugin,
	busy,
	installing,
	onInstall,
}: {
	readonly plugin: AvailablePlugin;
	readonly busy: boolean;
	readonly installing: boolean;
	readonly onInstall: () => void;
}): React.JSX.Element {
	const { t } = useTranslation();
	const navigate = useNavigate();

	return (
		<Card
			size="sm"
			role="link"
			tabIndex={0}
			className="cursor-pointer transition-colors hover:bg-muted hover:ring-foreground/20 focus-visible:bg-muted focus-visible:ring-foreground/20"
			onClick={() => navigate(`/settings/plugins/marketplace/${plugin.id}`)}
			onKeyDown={(event) => {
				if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
					event.preventDefault();
					navigate(`/settings/plugins/marketplace/${plugin.id}`);
				}
			}}
		>
			<CardHeader className="flex flex-1 items-center gap-3">
				<PluginIcon plugin={plugin} className="size-8" />
				<div className="flex min-w-0 flex-1 flex-col gap-1">
					<div className="flex items-center gap-2">
						<CardTitle className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
							<span className="truncate">{plugin.title}</span>
						</CardTitle>
						<Button
							type="button"
							size="sm"
							disabled={busy}
							onClick={(event) => {
								event.stopPropagation();
								onInstall();
							}}
							onKeyDown={(event) => event.stopPropagation()}
						>
							{installing && <LoaderCircle className="animate-spin" aria-hidden="true" />}
							{installing
								? t('settings.integrations.installed.installing')
								: plugin.update
									? t('settings.integrations.marketplace.update')
									: t('settings.integrations.installed.install')}
						</Button>
					</div>
					<CardDescription className="line-clamp-1">{plugin.description}</CardDescription>
					<div className="flex items-center gap-3 text-xs text-muted-foreground">
						<span className="flex items-center gap-1">
							<User className="size-3" aria-hidden="true" />
							<span className="sr-only">{t('settings.integrations.plugin.author')}</span>
							{plugin.author}
						</span>
						<span className="flex items-center gap-1">
							<Tag className="size-3" aria-hidden="true" />
							<span className="sr-only">{t('settings.integrations.plugin.version')}</span>
							{plugin.version}
						</span>
					</div>
				</div>
			</CardHeader>
		</Card>
	);
}
