import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Download, Search } from 'lucide-react';
import type { AvailablePlugin, PluginInfo, PluginInstallProgress } from '@shared/plugin_types';
import { formatFileSize } from '@/pages/home/attachments/size';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import Install from '../../settings/pages/plugins/Install';
import { SetupStepHeader } from './SetupStepHeader';
import { Plugin } from './Plugin';

const chat = (categories: readonly string[]): boolean =>
	categories.some((category) => category.toUpperCase() === 'LLM');

export function SetupPluginsStep({
	onReady,
}: {
	readonly onReady: (ready: boolean) => void;
}): React.JSX.Element {
	const { t } = useTranslation();
	const [browsing, setBrowsing] = useState(false);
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
	const downloaded =
		installed?.filter(
			(plugin) =>
				!plugin.builtIn &&
				!available?.some((item) => item.id === plugin.id) &&
				matches(`${plugin.name} ${plugin.description ?? ''}`)
		) ?? [];
	const catalog = available
		?.filter((plugin) => matches(`${plugin.title} ${plugin.description}`))
		.sort((first, second) => Number(chat(second.categories)) - Number(chat(first.categories)));
	const installedBadge = (
		<Badge variant="secondary">
			<Check aria-hidden="true" />
			{t('start.plugins.installed')}
		</Badge>
	);

	useEffect(() => {
		void window.plugins
			.list()
			.then(setInstalled)
			.catch((caught) => setError(caught instanceof Error ? caught.message : String(caught)));
		return window.plugins.onInstallProgress(setProgress);
	}, []);

	useEffect(() => {
		onReady(
			installing === null &&
				Boolean(installed?.some((plugin) => plugin.enabled && !plugin.error && chat(plugin.categories)))
		);
	}, [installed, installing, onReady]);

	const browse = (): void => {
		setBrowsing(true);
		setError('');
		setAvailable(null);
		void window.plugins
			.available()
			.then(setAvailable)
			.catch(() => {
				setError(t('start.plugins.offline'));
				setAvailable([]);
			});
	};
	const install = async (plugin: AvailablePlugin): Promise<void> => {
		setInstalling(plugin.id);
		setProgress(null);
		setFailed(null);
		cancelling.current = false;
		try {
			await window.plugins.installCatalog(plugin.id);
			await window.plugins.setEnabled(plugin.id, true);
			setInstalled(await window.plugins.list());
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
		if (progress?.id !== id) return t('settings.integrations.installed.installing');
		return progress.total
			? t('start.plugins.progress', {
				received: formatFileSize(progress.received),
				total: formatFileSize(progress.total),
			})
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
			{browsing ? (
				<div className="relative mt-6 shrink-0">
					<Search
						className="pointer-events-none absolute top-1/2 z-10 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
						aria-hidden="true"
					/>
					<Input
						type="search"
						autoFocus
						className="pl-8"
						placeholder={t('settings.integrations.search')}
						aria-label={t('settings.integrations.search')}
						value={query}
						onChange={(event) => setQuery(event.target.value)}
					/>
				</div>
			) : null}
			<div className="no-scrollbar mt-4 min-h-0 overflow-y-auto pb-8">
				<div className="grid gap-3">
					{downloaded.map((plugin) => (
						<Plugin
							key={plugin.id}
							plugin={plugin}
							title={plugin.name}
							description={plugin.description}
							author={plugin.author}
							version={plugin.version}
							badge={chat(plugin.categories) ? t('settings.integrations.plugin.capabilities.llm') : undefined}
							error={plugin.error}
							action={
								plugin.enabled || plugin.error ? (
									installedBadge
								) : (
									<Button
										type="button"
										size="sm"
										onClick={() =>
											void window.plugins
												.setEnabled(plugin.id, true)
												.then(() => window.plugins.list())
												.then(setInstalled)
												.catch((caught) =>
													setError(caught instanceof Error ? caught.message : String(caught))
												)
										}
									>
										{t('settings.integrations.installed.enableAction')}
									</Button>
								)
							}
						/>
					))}
					{!browsing ? (
						<Button type="button" variant="outline" className="justify-self-start" onClick={browse}>
							<Download aria-hidden="true" />
							{t('start.plugins.browse')}
						</Button>
					) : catalog === undefined ? (
						<p className="text-sm text-muted-foreground">{t('settings.integrations.marketplace.loading')}</p>
					) : catalog.length === 0 ? (
						error ? (
							<Button type="button" variant="outline" className="justify-self-start" onClick={browse}>
								{t('common.tryAgain')}
							</Button>
						) : (
							<p className="text-sm text-muted-foreground">{t('settings.integrations.noResults')}</p>
						)
					) : (
						catalog.map((plugin) => (
							<Plugin
								key={plugin.id}
								plugin={plugin}
								title={plugin.title}
								description={plugin.description}
								author={plugin.author}
								version={plugin.version}
								badge={chat(plugin.categories) ? t('settings.integrations.plugin.capabilities.llm') : undefined}
								error={
									failed?.id === plugin.id
										? t('start.plugins.failed', { message: failed.message })
										: undefined
								}
								action={
									installing === plugin.id ? (
										<>
											<span role="status" className="text-xs tabular-nums text-muted-foreground">
												{progressLabel(plugin.id)}
											</span>
											<Button type="button" size="sm" variant="outline" onClick={() => cancel(plugin.id)}>
												{t('settings.integrations.cancel')}
											</Button>
										</>
									) : installed?.some((item) => item.id === plugin.id && item.version === plugin.version) ? (
										installedBadge
									) : (
										<Button
											type="button"
											size="sm"
											disabled={installing !== null}
											onClick={() =>
												failed?.id === plugin.id ? void install(plugin) : setPending(plugin)
											}
										>
											{failed?.id === plugin.id
												? t('common.tryAgain')
												: plugin.update
													? t('settings.integrations.marketplace.update')
													: t('settings.integrations.installed.install')}
										</Button>
									)
								}
							/>
						))
					)}
				</div>
			</div>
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
