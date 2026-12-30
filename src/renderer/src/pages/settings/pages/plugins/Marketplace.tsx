import React, { useEffect, useRef, useState } from 'react';
import { AppWindow, Boxes, Folder, Hash, LoaderCircle, Plug, Tag, User } from '@kucedr/icons';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { AvailablePlugin } from '@shared/plugin_types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { handleExternalLinkClick } from '@/lib/external-links';
import {
	SettingsEmptyState,
	SettingsPageSkeleton,
	SettingsNotice,
	SettingsPageShell,
} from '../../components';
import Meta from './Meta';
import PluginIcon from './PluginIcon';

export default function MarketplacePage(): React.JSX.Element {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { pluginId } = useParams<{ pluginId: string }>();
	const [plugin, setPlugin] = useState<AvailablePlugin | null | undefined>(undefined);
	const [installing, setInstalling] = useState(false);
	const [error, setError] = useState('');
	const shown = useRef<string | undefined>(undefined);

	useEffect(() => {
		let active = true;
		shown.current = pluginId;
		window.plugins
			.available()
			.then((plugins) => {
				// The address changes before the page does: the user may be on another page already.
				if (!active || !window.location.hash.endsWith(`/marketplace/${pluginId}`)) return;
				const found = plugins.find((item) => item.id === pluginId);
				// Already installed and up to date: its own page shows it.
				if (!found) navigate(`/settings/plugins/${pluginId}`, { replace: true });
				else setPlugin(found);
			})
			.catch((caught) => {
				if (!active) return;
				setError(caught instanceof Error ? caught.message : String(caught));
				setPlugin(null);
			});
		return () => {
			active = false;
			shown.current = undefined;
		};
	}, [navigate, pluginId]);

	const install = async (id: string): Promise<void> => {
		setInstalling(true);
		setError('');
		try {
			await window.plugins.installCatalog(id);
			if (shown.current === id) navigate(`/settings/plugins/${id}`, { replace: true });
			else setInstalling(false);
		} catch (caught) {
			if (shown.current === id) setError(caught instanceof Error ? caught.message : String(caught));
			setInstalling(false);
		}
	};

	if (plugin === undefined) {
		return <SettingsPageSkeleton />;
	}

	if (plugin === null) {
		return (
			<SettingsPageShell>
				{error ? (
					<SettingsNotice variant="destructive">{error}</SettingsNotice>
				) : (
					<SettingsEmptyState
						icon={Plug}
						title={t('settings.integrations.plugin.notFound')}
						description={t('settings.integrations.plugin.notFoundDescription')}
					/>
				)}
			</SettingsPageShell>
		);
	}

	const kinds: Record<string, string> = {
		apps: t('settings.integrations.plugin.apps'),
		mcp: t('settings.integrations.plugin.mcp'),
		providers: t('settings.integrations.plugin.providers'),
		skills: t('settings.integrations.plugin.skills'),
		scripts: t('settings.integrations.plugin.scripts'),
		themes: t('settings.integrations.plugin.themes'),
		channels: t('settings.channels.title'),
	};
	const details = [
		{ key: 'id', title: t('settings.integrations.plugin.id'), icon: Hash, value: plugin.id },
		{
			key: 'author',
			title: t('settings.integrations.plugin.author'),
			icon: User,
			value: plugin.author,
		},
		{
			key: 'minAppVersion',
			title: t('settings.integrations.plugin.minAppVersion'),
			icon: AppWindow,
			value: plugin.minAppVersion,
		},
		{
			key: 'categories',
			title: t('settings.integrations.plugin.categories'),
			icon: Folder,
			value: plugin.categories.join(', '),
		},
		{
			key: 'contains',
			title: t('settings.integrations.plugin.contains'),
			icon: Boxes,
			value: plugin.contains.map((kind) => kinds[kind]).join(', '),
		},
	].filter((row) => row.value);

	return (
		<SettingsPageShell>
			{error && <SettingsNotice variant="destructive">{error}</SettingsNotice>}
			<header className="mb-6 flex items-start gap-4 py-2">
				<PluginIcon plugin={plugin} className="size-14" />
				<div className="min-w-0 flex-1">
					<h1 className="text-3xl font-normal leading-9 text-foreground">{plugin.title}</h1>
					<p className="mt-1.5 max-w-2xl text-base leading-5 text-muted-foreground">
						{plugin.description}
					</p>
					<Meta rows={details} />
					{plugin.website && (
						<a
							href={plugin.website}
							onClick={handleExternalLinkClick}
							className="mt-2 block w-fit text-sm text-primary underline-offset-4 hover:underline"
						>
							{t('settings.integrations.plugin.website')}
						</a>
					)}
					<Button
						type="button"
						size="sm"
						className="mt-4"
						disabled={installing}
						onClick={() => void install(plugin.id)}
					>
						{installing && <LoaderCircle className="animate-spin" aria-hidden="true" />}
						{installing
							? t('settings.integrations.installed.installing')
							: plugin.update
								? t('settings.integrations.marketplace.update')
								: t('settings.integrations.installed.install')}
					</Button>
				</div>
				<Badge
					variant="outline"
					className="shrink-0"
					title={t('settings.integrations.plugin.version')}
				>
					<Tag />
					{plugin.version}
				</Badge>
			</header>
		</SettingsPageShell>
	);
}
