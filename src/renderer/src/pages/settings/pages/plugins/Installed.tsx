import React from 'react';
import { useNavigate } from 'react-router-dom';
import { LoaderCircle, MoreHorizontal, Power, PowerOff, Tag, Trash2, User } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { PluginInfo } from '@shared/plugin_types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import PluginIcon from './PluginIcon';

export default function Installed({
	plugin,
	update,
	busy,
	installing,
	onUpdate,
	onToggle,
	onRemove,
}: {
	readonly plugin: PluginInfo;
	readonly update: boolean;
	readonly busy: boolean;
	readonly installing: boolean;
	readonly onUpdate: () => void;
	readonly onToggle: () => void;
	readonly onRemove: () => void;
}): React.JSX.Element {
	const { t } = useTranslation();
	const navigate = useNavigate();

	return (
		<Card
			size="sm"
			role="link"
			tabIndex={0}
			className="cursor-pointer transition-colors hover:bg-muted hover:ring-foreground/20 focus-visible:bg-muted focus-visible:ring-foreground/20"
			onClick={() => navigate(`/settings/plugins/${plugin.id}`)}
			onKeyDown={(event) => {
				if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
					event.preventDefault();
					navigate(`/settings/plugins/${plugin.id}`);
				}
			}}
		>
			<CardHeader className="flex flex-1 items-center gap-3">
				<PluginIcon plugin={plugin} className="size-8" />
				<div className="flex min-w-0 flex-1 flex-col gap-1">
					<div className="flex items-center gap-2">
						<CardTitle className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
							<span className="truncate">{plugin.name}</span>
							{!plugin.enabled && (
								<Badge variant="secondary">{t('settings.integrations.installed.disabled')}</Badge>
							)}
							{plugin.error && (
								<Badge variant="destructive">
									{t('settings.integrations.installed.unavailable')}
								</Badge>
							)}
						</CardTitle>
						<div
							className="flex shrink-0 items-center gap-1"
							onClick={(event) => event.stopPropagation()}
							onKeyDown={(event) => event.stopPropagation()}
						>
							{update && (
								<Button type="button" size="sm" disabled={busy} onClick={onUpdate}>
									{installing && <LoaderCircle className="animate-spin" aria-hidden="true" />}
									{installing
										? t('settings.integrations.installed.installing')
										: t('settings.integrations.marketplace.update')}
								</Button>
							)}
							{!plugin.core && (
								<DropdownMenu>
									<DropdownMenuTrigger asChild>
										<Button
											variant="ghost"
											size="icon-sm"
											disabled={busy}
											aria-label={t('settings.integrations.options', { name: plugin.name })}
										>
											<MoreHorizontal className="size-4" />
										</Button>
									</DropdownMenuTrigger>
									<DropdownMenuContent align="end">
										<DropdownMenuItem disabled={Boolean(plugin.error)} onSelect={onToggle}>
											{plugin.enabled ? <PowerOff /> : <Power />}
											{plugin.enabled
												? t('settings.integrations.installed.disable')
												: t('settings.integrations.installed.enableAction')}
										</DropdownMenuItem>
										{!plugin.builtIn && (
											<DropdownMenuItem onSelect={onRemove}>
												<Trash2 />
												{t('settings.integrations.uninstall', { name: plugin.name })}
											</DropdownMenuItem>
										)}
									</DropdownMenuContent>
								</DropdownMenu>
							)}
						</div>
					</div>
					<CardDescription className="line-clamp-1">
						{plugin.error ?? plugin.description}
					</CardDescription>
					<div className="flex items-center gap-3 text-xs text-muted-foreground">
						{plugin.author && (
							<span className="flex items-center gap-1">
								<User className="size-3" aria-hidden="true" />
								<span className="sr-only">{t('settings.integrations.plugin.author')}</span>
								{plugin.author}
							</span>
						)}
						{plugin.version && (
							<span className="flex items-center gap-1">
								<Tag className="size-3" aria-hidden="true" />
								<span className="sr-only">{t('settings.integrations.plugin.version')}</span>
								{plugin.version}
							</span>
						)}
					</div>
				</div>
			</CardHeader>
		</Card>
	);
}
