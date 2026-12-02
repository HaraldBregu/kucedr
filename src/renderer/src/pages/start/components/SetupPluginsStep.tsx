import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Search } from 'lucide-react';
import type { AvailablePlugin, PluginInfo, PluginInstallProgress } from '@shared/plugin_types';
import { formatFileSize } from '@/pages/home/attachments/size';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import Install from '../../settings/pages/plugins/Install';
import { SetupStepHeader } from './SetupStepHeader';
import { Plugin } from './Plugin';

export function SetupPluginsStep(): React.JSX.Element {
	const { t } = useTranslation();
	const [tab, setTab] = useState<'installed' | 'download'>('installed');
	const [installed, setInstalled] = useState<PluginInfo[] | null>(null);
	const [available, setAvailable] = useState<AvailablePlugin[] | null>(null);
	const [pending, setPending] = useState<AvailablePlugin | null>(null);
	const [installing, setInstalling] = useState<string | null>(null);
	const [progress, setProgress] = useState<PluginInstallProgress | null>(null);
	const [failed, setFailed] = useState<{ id: string; message: string } | null>(null);
	const cancelling = useRef(false);
	const [error, setError] = useState('');
	const [query, setQuery] = useState('');
	const matches = (text: string): boolean =>
		text.toLowerCase().includes(query.trim().toLowerCase());
	const filteredInstalled = installed?.filter((plugin) =>
		matches(`${plugin.name} ${plugin.description ?? ''}`)
	);
	const filteredAvailable = available?.filter((plugin) =>
		matches(`${plugin.title} ${plugin.description}`)
	);

	useEffect(() => {
		void window.plugins
			.list()
			.then(setInstalled)
			.catch((caught) => setError(caught instanceof Error ? caught.message : String(caught)));
		return window.plugins.onInstallProgress(setProgress);
	}, []);

	const browsing = tab === 'download';
	useEffect(() => {
		if (!browsing) return;
		void window.plugins
			.available()
			.then(setAvailable)
			.catch((caught) => setError(caught instanceof Error ? caught.message : String(caught)));
	}, [browsing]);

	const install = async (plugin: AvailablePlugin): Promise<void> => {
		setInstalling(plugin.id);
		setProgress(null);
		setFailed(null);
		cancelling.current = false;
		try {
			await window.plugins.installCatalog(plugin.id);
			await window.plugins.setEnabled(plugin.id, true);
			const [nextInstalled, nextAvailable] = await Promise.all([
				window.plugins.list(),
				window.plugins.available(),
			]);
			setInstalled(nextInstalled);
			setAvailable(nextAvailable);
		} catch (caught) {
			if (!cancelling.current)
				setFailed({ id: plugin.id, message: caught instanceof Error ? caught.message : String(caught) });
		} finally {
			setInstalling(null);
			setProgress(null);
		}
	};
	const toggle = (plugin: PluginInfo): void => {
		void window.plugins
			.setEnabled(plugin.id, !plugin.enabled)
			.then(() => window.plugins.list())
			.then(setInstalled)
			.catch((caught) => setError(caught instanceof Error ? caught.message : String(caught)));
	};
	const cancel = (id: string): void => {
		cancelling.current = true;
		void window.plugins.cancelInstall(id);
	};
	const progressLabel = (id: string): string => {
		if (progress?.id !== id) return 'Starting…';
		return progress.total
			? `${formatFileSize(progress.received)} of ${formatFileSize(progress.total)}`
			: formatFileSize(progress.received);
	};

	return (
		<div className="mx-auto flex h-full min-h-0 w-full max-w-3xl flex-col pt-8">
			<SetupStepHeader title={t('start.steps.extras.title')} description={t('start.steps.extras.description')} />
			{error && (
				<p
					className="mt-4 shrink-0 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
					role="alert"
				>
					{error}
				</p>
			)}
			<Tabs
				className="mt-6 min-h-0 flex-1"
				value={tab}
				onValueChange={(value) => setTab(value as 'installed' | 'download')}
			>
				<TabsList>
					<TabsTrigger value="installed">Installed</TabsTrigger>
					<TabsTrigger value="download">
						<Download />
						Download plugins
					</TabsTrigger>
				</TabsList>
				<div className="relative mt-2">
					<Search
						className="pointer-events-none absolute top-1/2 z-10 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
						aria-hidden="true"
					/>
					<Input
						type="search"
						className="pl-8"
						placeholder="Search plugins"
						aria-label="Search plugins"
						value={query}
						onChange={(event) => setQuery(event.target.value)}
					/>
				</div>
				<TabsContent value="installed" className="no-scrollbar mt-2 min-h-0 overflow-y-auto pb-8">
					{filteredInstalled === undefined ? (
						<p className="text-sm text-muted-foreground">Loading plugins…</p>
					) : filteredInstalled.length === 0 ? (
						<p className="text-sm text-muted-foreground">
							{query ? 'No matching plugins.' : 'No plugins installed.'}
						</p>
					) : (
						<div className="grid gap-3">
							{filteredInstalled.map((plugin) => (
								<Plugin
									key={plugin.id}
									plugin={plugin}
									title={plugin.name}
									description={plugin.description}
									author={plugin.author}
									version={plugin.version}
									badge={plugin.builtIn ? 'Built-in' : 'Downloaded'}
									error={plugin.error}
									action={
										plugin.builtIn ? undefined : (
											<Switch
												checked={plugin.enabled}
												disabled={Boolean(plugin.error)}
												aria-label={`${plugin.enabled ? 'Disable' : 'Enable'} ${plugin.name}`}
												onCheckedChange={() => toggle(plugin)}
											/>
										)
									}
								/>
							))}
						</div>
					)}
				</TabsContent>
				<TabsContent value="download" className="no-scrollbar mt-2 min-h-0 overflow-y-auto pb-8">
					{filteredAvailable === undefined ? (
						<p className="text-sm text-muted-foreground">Loading plugins…</p>
					) : filteredAvailable.length === 0 ? (
						<p className="text-sm text-muted-foreground">
							{query ? 'No matching plugins.' : 'Every plugin in the catalog is installed.'}
						</p>
					) : (
						<div className="grid gap-3">
							{filteredAvailable.map((plugin) => (
								<Plugin
									key={plugin.id}
									plugin={plugin}
									title={plugin.title}
									description={plugin.description}
									author={plugin.author}
									version={plugin.version}
									error={failed?.id === plugin.id ? `Could not install: ${failed.message}` : undefined}
									action={
										installing === plugin.id ? (
											<>
												<span role="status" className="text-xs tabular-nums text-muted-foreground">
													{progressLabel(plugin.id)}
												</span>
												<Button type="button" size="sm" variant="outline" onClick={() => cancel(plugin.id)}>
													Cancel
												</Button>
											</>
										) : (
											<Button
												type="button"
												size="sm"
												disabled={installing !== null}
												onClick={() =>
													failed?.id === plugin.id ? void install(plugin) : setPending(plugin)
												}
											>
												{failed?.id === plugin.id ? 'Retry' : plugin.update ? 'Update' : 'Install'}
											</Button>
										)
									}
								/>
							))}
						</div>
					)}
				</TabsContent>
			</Tabs>
			<Install
				plugin={pending}
				onCancel={() => setPending(null)}
				onConfirm={(plugin) => {
					setPending(null);
					void install(plugin);
				}}
			/>
		</div>
	);
}
