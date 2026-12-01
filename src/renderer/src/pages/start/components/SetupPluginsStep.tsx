import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Search, Tag, User } from 'lucide-react';
import type { AvailablePlugin, PluginInfo, PluginInstallProgress } from '@shared/plugin_types';
import { formatFileSize } from '@/pages/home/attachments/size';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import Install from '../../settings/pages/plugins/Install';
import PluginIcon from '../../settings/pages/plugins/PluginIcon';
import { SetupStepHeader } from './SetupStepHeader';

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
		void Promise.all([window.plugins.list(), window.plugins.available()])
			.then(([nextInstalled, nextAvailable]) => {
				setInstalled(nextInstalled);
				setAvailable(nextAvailable);
			})
			.catch((caught) => setError(caught instanceof Error ? caught.message : String(caught)));
		return window.plugins.onInstallProgress(setProgress);
	}, []);

	const install = async (plugin: AvailablePlugin): Promise<void> => {
		setInstalling(plugin.id);
		setProgress(null);
		setFailed(null);
		cancelling.current = false;
		try {
			await window.plugins.installCatalog(plugin.id);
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
				<TabsContent value="installed" className="mt-2 min-h-0 overflow-y-auto pb-8">
					{filteredInstalled === undefined ? (
						<p className="text-sm text-muted-foreground">Loading plugins…</p>
					) : filteredInstalled.length === 0 ? (
						<p className="text-sm text-muted-foreground">
							{query ? 'No matching plugins.' : 'No plugins installed.'}
						</p>
					) : (
						<div className="grid gap-3">
							{filteredInstalled.map((plugin) => (
								<Card key={plugin.id} size="sm">
									<CardHeader className="flex items-center gap-3">
										<PluginIcon plugin={plugin} className="size-10" />
										<div className="min-w-0 flex-1">
											<div className="flex flex-wrap items-center gap-2">
												<CardTitle className="truncate">{plugin.name}</CardTitle>
												<Badge variant="secondary">
													{plugin.builtIn ? 'Built-in' : 'Downloaded'}
												</Badge>
											</div>
											<CardDescription className="mt-1 line-clamp-1">
												{plugin.error ?? plugin.description}
											</CardDescription>
											<div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
												{plugin.author && (
													<span className="flex items-center gap-1">
														<User className="size-3" aria-hidden="true" />
														{plugin.author}
													</span>
												)}
												{plugin.version && (
													<span className="flex items-center gap-1">
														<Tag className="size-3" aria-hidden="true" />
														{plugin.version}
													</span>
												)}
											</div>
										</div>
									</CardHeader>
								</Card>
							))}
						</div>
					)}
				</TabsContent>
				<TabsContent value="download" className="mt-2 min-h-0 overflow-y-auto pb-8">
					{filteredAvailable === undefined ? (
						<p className="text-sm text-muted-foreground">Loading plugins…</p>
					) : filteredAvailable.length === 0 ? (
						<p className="text-sm text-muted-foreground">
							{query ? 'No matching plugins.' : 'Every plugin in the catalog is installed.'}
						</p>
					) : (
						<div className="grid gap-3">
							{filteredAvailable.map((plugin) => (
								<Card key={plugin.id} size="sm">
									<CardHeader className="flex items-center gap-3">
										<PluginIcon plugin={plugin} className="size-10" />
										<div className="min-w-0 flex-1">
											<CardTitle className="truncate leading-5">{plugin.title}</CardTitle>
											<CardDescription className="mt-1 line-clamp-1">
												{plugin.description}
											</CardDescription>
											{failed?.id === plugin.id && (
												<p role="alert" className="mt-1 text-xs text-destructive">
													Could not install: {failed.message}
												</p>
											)}
											<div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
												<span className="flex items-center gap-1">
													<User className="size-3" aria-hidden="true" />
													{plugin.author}
												</span>
												<span className="flex items-center gap-1">
													<Tag className="size-3" aria-hidden="true" />
													{plugin.version}
												</span>
											</div>
										</div>
										{installing === plugin.id ? (
											<div className="flex shrink-0 items-center gap-2">
												<span role="status" className="text-xs tabular-nums text-muted-foreground">
													{progressLabel(plugin.id)}
												</span>
												<Button type="button" size="sm" variant="outline" onClick={() => cancel(plugin.id)}>
													Cancel
												</Button>
											</div>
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
										)}
									</CardHeader>
								</Card>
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
