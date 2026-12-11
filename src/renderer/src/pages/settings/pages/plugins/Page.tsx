import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AvailablePlugin, PluginInfo } from '@shared/plugin_types';
import {
	SettingsLoadingRows,
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
} from '../../components';
import { SettingsFilter } from '../../components/filter';
import { useSettingsFilter } from '../../hooks/filter';
import Available from './Available';
import Confirm from './Confirm';
import Install from './Install';
import Installed from './Installed';

type Item =
	| { readonly installed: PluginInfo; readonly update?: AvailablePlugin }
	| { readonly available: AvailablePlugin };

const PluginsPage = (): React.JSX.Element => {
	const { t } = useTranslation();
	const [successMessage, setSuccessMessage] = useState('');
	const [installed, setInstalled] = useState<PluginInfo[]>([]);
	const [available, setAvailable] = useState<AvailablePlugin[] | null>(null);
	const [order, setOrder] = useState<string[]>([]);
	const [busy, setBusy] = useState(false);
	const [installing, setInstalling] = useState<string | null>(null);
	const [error, setError] = useState('');
	const [pending, setPending] = useState<AvailablePlugin | null>(null);
	const [pendingRemoval, setPendingRemoval] = useState<PluginInfo | null>(null);

	const load = useCallback(async (): Promise<void> => {
		const list = await window.plugins.list();
		setInstalled(list);
		const catalogue = await window.plugins.available();
		setAvailable(catalogue);
		setOrder((current) => [
			...new Set([...current, ...[...list, ...catalogue].map((plugin) => plugin.id)]),
		]);
	}, []);

	useEffect(() => {
		load().catch((caught) => setError(caught instanceof Error ? caught.message : String(caught)));
	}, [load]);

	const run = async (action: () => Promise<void>): Promise<void> => {
		setBusy(true);
		setError('');
		try {
			await action();
			await load();
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : String(caught));
		} finally {
			setBusy(false);
			setInstalling(null);
		}
	};

	const install = (plugin: AvailablePlugin): void => {
		setInstalling(plugin.id);
		void run(async () => {
			const { name } = await window.plugins.installCatalog(plugin.id);
			setSuccessMessage(t('settings.integrations.uploaded', { name }));
		});
	};

	const catalog = new Map((available ?? []).map((plugin) => [plugin.id, plugin]));
	const ids = new Set(installed.map((plugin) => plugin.id));
	const items: Item[] = [
		...installed.map((plugin) => ({ installed: plugin, update: catalog.get(plugin.id) })),
		...(available ?? [])
			.filter((plugin) => !ids.has(plugin.id))
			.map((plugin) => ({ available: plugin })),
	];
	const rank = (item: Item): number =>
		order.indexOf('installed' in item ? item.installed.id : item.available.id) + 1 ||
		order.length + 1;
	items.sort((a, b) => rank(a) - rank(b));

	const filter = useSettingsFilter(items, {
		text: (item) =>
			'installed' in item
				? `${item.installed.name} ${item.installed.description ?? ''} ${item.installed.id} ${item.installed.author ?? ''}`
				: `${item.available.title} ${item.available.description} ${item.available.id} ${item.available.author}`,
		category: (item) =>
			'installed' in item
				? [item.installed.builtIn ? 'builtIn' : 'downloaded', ...item.installed.categories]
				: item.available.categories,
		order: ['builtIn', 'downloaded'],
	});

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.integrations.title')}
				description={t('settings.integrations.description')}
			/>
			{successMessage && <SettingsNotice autoDismiss>{successMessage}</SettingsNotice>}
			{error && <SettingsNotice variant="destructive">{error}</SettingsNotice>}
			<section className="flex flex-col gap-4 pb-4">
				<SettingsFilter filter={filter} placeholder={t('settings.integrations.search')} />
				<div className="grid grid-cols-1 gap-3">
					{filter.items.map((item) =>
						'installed' in item ? (
							<Installed
								key={item.installed.id}
								plugin={item.installed}
								update={Boolean(item.update)}
								busy={busy}
								installing={installing === item.installed.id}
								onUpdate={() => setPending(item.update ?? null)}
								onToggle={() =>
									void run(() =>
										window.plugins.setEnabled(item.installed.id, !item.installed.enabled)
									)
								}
								onRemove={() => setPendingRemoval(item.installed)}
							/>
						) : (
							<Available
								key={item.available.id}
								plugin={item.available}
								busy={busy}
								installing={installing === item.available.id}
								onInstall={() => setPending(item.available)}
							/>
						)
					)}
				</div>
				{available === null && !error && (
					<SettingsPanel>
						<SettingsLoadingRows rows={3} />
					</SettingsPanel>
				)}
			</section>
			<Install
				plugin={pending}
				onCancel={() => setPending(null)}
				onConfirm={(plugin) => {
					setPending(null);
					install(plugin);
				}}
			/>
			<Confirm
				name={pendingRemoval?.name ?? ''}
				open={pendingRemoval !== null}
				disabled={busy}
				onCancel={() => setPendingRemoval(null)}
				onConfirm={() => {
					const plugin = pendingRemoval;
					setPendingRemoval(null);
					if (plugin) void run(() => window.plugins.remove(plugin.id));
				}}
			/>
		</SettingsPageShell>
	);
};

export default PluginsPage;
