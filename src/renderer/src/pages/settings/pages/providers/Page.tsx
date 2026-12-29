import React, { useEffect, useState } from 'react';
import {
	AlertTriangle,
	Database,
	ExternalLink,
	LoaderCircle,
	MoreHorizontal,
	Plug,
	Plus,
} from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { ProviderAvatar } from '@/components/provider-avatar';
import { SignIn } from '@/components/app/SignIn';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Item, ItemActions, ItemContent, ItemTitle } from '@/components/ui/item';
import { Label } from '@/components/ui/label';
import { openExternalUrl } from '@/lib/external-links';
import { cn } from '@/lib/utils';
import type { StoredProviderKind } from '@shared/provider_types';
import type { SearchEngineId, SearchSettings } from '@shared/search_types';
import type { McpData } from '@shared/mcp_types';
import { hint } from '@shared/hint';
import { databaseCatalog } from './database';
import { acceptsBaseUrl } from './url';
import { mcps, modelsFor, providers } from '@/lib/providers';
import {
	actionableProviderCatalog,
	actionableSearchCatalog,
	getErrorMessage,
} from '../../../start/setupConstants';
import type { ProviderCatalogItem, ProviderSetupEntry } from '../../../start/setupTypes';
import {
	SettingsEmptyState,
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsSection,
} from '../../components';
import { McpCard } from './McpCard';
import { CustomMcpCard } from '../mcp/components/CustomMcpCard';
import { McpServerForm } from '../mcp/components/McpServerForm';
import { useMcpServers } from '../mcp/hooks/useMcpServers';
import { CUSTOM_PROVIDER_ID } from '@shared/providers/custom';

type ProviderKind = Exclude<StoredProviderKind, 'channels'> | 'search';
export type ProviderSetupSection = 'models' | 'search' | 'mcp' | 'databases';

const SECTION_HEADERS: Record<ProviderSetupSection, { titleKey: string; descriptionKey: string }> =
	{
		models: {
			titleKey: 'settings.overview.groups.mlModels',
			descriptionKey: 'settings.overview.descriptions.providers',
		},
		search: {
			titleKey: 'settings.tabs.services',
			descriptionKey: 'settings.overview.descriptions.services',
		},
		databases: {
			titleKey: 'settings.tabs.databases',
			descriptionKey: 'settings.overview.descriptions.databases',
		},
		mcp: {
			titleKey: 'settings.tabs.mcp',
			descriptionKey: 'settings.overview.descriptions.mcp',
		},
	};

function allCatalogItems(section?: ProviderSetupSection): readonly ProviderCatalogItem[] {
	if (section === 'databases') return databaseCatalog();
	return [...actionableProviderCatalog(), ...actionableSearchCatalog()];
}

interface ProvidersPageProps {
	readonly embedded?: boolean;
	readonly section?: ProviderSetupSection;
}

const ProvidersPage: React.FC<ProvidersPageProps> = ({ embedded = false, section }) => {
	const { t } = useTranslation();
	const [providerEntries, setProviderEntries] = useState<ProviderSetupEntry[]>(() =>
		allCatalogItems(section).map((provider) => ({
			providerId: provider.id,
			apiKey: '',
			apiKeySaved: false,
			editing: false,
		}))
	);
	const [customProvider, setCustomProvider] = useState({
		apiKey: '',
		baseUrl: '',
		saved: false,
		hint: '',
		savedBaseUrl: '',
		editing: false,
	});
	const [savingProviderId, setSavingProviderId] = useState<string | null>(null);
	const [loaded, setLoaded] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [searchSettings, setSearchSettings] = useState<SearchSettings | null>(null);
	const [enabledDatabaseIds, setEnabledDatabaseIds] = useState<readonly string[]>([]);
	const [addingCustomMcp, setAddingCustomMcp] = useState(false);
	const { servers: mcpServers, load: loadMcpServers } = useMcpServers();
	const { state: authState, localOnly } = useAuth();
	const signedIn = authState.status === 'signedIn' && !localOnly;
	const [signInOpen, setSignInOpen] = useState(false);

	useEffect(() => {
		let cancelled = false;
		if (section === 'databases') {
			void window.provider.listEnabledPlugins().then((enabled) => {
				if (!cancelled) setEnabledDatabaseIds(enabled.database);
			});
		}

		void Promise.all([
			window.provider.list(section === 'databases' ? 'databases' : 'models'),
			window.search.listProviders(),
		])
			.then(([storedProviders, storedSearchProviders]) => {
				if (cancelled) return;
				const savedProviders = new Map(
					[...storedProviders, ...storedSearchProviders].map((provider) => [provider.id, provider])
				);
				setProviderEntries((currentEntries) =>
					allCatalogItems(section).map((provider) => {
						const current = currentEntries.find((entry) => entry.providerId === provider.id);
						const savedBaseUrl = savedProviders.get(provider.id)?.baseUrl ?? '';
						const setting = provider.baseUrlSetting;
						const customBaseUrl =
							setting && acceptsBaseUrl(setting, savedBaseUrl) ? savedBaseUrl : '';
						const saved = savedProviders.get(provider.id)?.saved ?? false;

						return {
							providerId: provider.id,
							apiKey: current?.apiKey ?? '',
							...(setting
								? {
										baseUrl: current?.baseUrl ?? customBaseUrl,
										savedBaseUrl: customBaseUrl,
									}
								: {}),
							apiKeySaved: saved,
							apiKeyHint: savedProviders.get(provider.id)?.hint,
							editing: saved && !current?.apiKeySaved ? false : (current?.editing ?? false),
						};
					})
				);
				const custom = savedProviders.get(CUSTOM_PROVIDER_ID);
				if (custom?.baseUrl) {
					setCustomProvider({
						apiKey: '',
						baseUrl: custom.baseUrl,
						saved: custom.saved,
						hint: custom.hint ?? '',
						savedBaseUrl: custom.baseUrl,
						editing: false,
					});
				}
			})
			.catch((err) => {
				if (cancelled) return;
				setError(getErrorMessage(err, t('settings.providers.errors.checkAccess')));
			})
			.finally(() => {
				if (!cancelled) setLoaded(true);
			});
		void window.search.getSettings().then(
			(settings) => {
				if (!cancelled) setSearchSettings(settings);
			},
			(err) => {
				if (!cancelled) setError(getErrorMessage(err, t('settings.providers.errors.loadSearch')));
			}
		);

		return () => {
			cancelled = true;
		};
	}, [section, t]);

	const updateProviderEntry = (providerId: string, patch: Partial<ProviderSetupEntry>): void => {
		setProviderEntries((currentEntries) => {
			if (!currentEntries.some((entry) => entry.providerId === providerId)) {
				return [
					...currentEntries,
					{
						providerId,
						apiKey: '',
						apiKeySaved: false,
						editing: false,
						...patch,
					},
				];
			}
			return currentEntries.map((entry) =>
				entry.providerId === providerId ? { ...entry, ...patch } : entry
			);
		});
	};

	const handleProviderApiKeyChange = (providerId: string, apiKey: string): void => {
		updateProviderEntry(providerId, { apiKey });
		setError(null);
	};

	const handleOpenProviderLink = (provider: ProviderCatalogItem): void => {
		if (!provider.apiConfigurationUrl) return;
		openExternalUrl(provider.apiConfigurationUrl);
	};

	const saveProviderEntry = async (
		providerId: string,
		kind: Exclude<StoredProviderKind, 'channels'>
	): Promise<void> => {
		const entry = providerEntries.find((item) => item.providerId === providerId);
		const apiKey = entry?.apiKey.trim() ?? '';
		if (!entry || (!apiKey && !entry.apiKeySaved)) return;

		setSavingProviderId(providerId);
		setError(null);
		try {
			const provider = allCatalogItems(section).find((item) => item.id === providerId);
			const setting = provider?.baseUrlSetting;
			const baseUrl = setting ? entry.baseUrl?.trim() : undefined;
			if (setting && baseUrl && !acceptsBaseUrl(setting, baseUrl))
				throw new Error(
					setting.errorMessage ??
						t('settings.providers.errors.invalidBaseUrl', {
							provider: provider.name,
							setting: setting.title ?? t('settings.providers.errors.baseUrl', 'base URL'),
							defaultValue: 'Enter a valid {{provider}} {{setting}}.',
						})
				);
			const saved = await window.provider.set({
				id: providerId,
				apiKey,
				kind,
				...(setting ? { baseUrl: baseUrl ?? '' } : {}),
			});
			if (!saved) return;
			updateProviderEntry(providerId, {
				apiKey: '',
				apiKeySaved: true,
				...(apiKey ? { apiKeyHint: hint(apiKey) } : {}),
				editing: false,
				...(setting ? { baseUrl, savedBaseUrl: baseUrl } : {}),
			});
		} catch (err) {
			setError(getErrorMessage(err, t('settings.providers.errors.saveKey')));
		} finally {
			setSavingProviderId(null);
		}
	};

	const signIn = async (providerId: string): Promise<void> => {
		setSavingProviderId(providerId);
		setError(null);
		try {
			const saved = await window.provider.login(providerId);
			updateProviderEntry(providerId, { apiKeySaved: true, apiKeyHint: saved.hint });
		} catch (err) {
			setError(getErrorMessage(err, t('settings.providers.errors.signIn')));
		} finally {
			setSavingProviderId(null);
		}
	};

	const saveSearchEntry = async (providerId: string): Promise<void> => {
		const entry = providerEntries.find((item) => item.providerId === providerId);
		const apiKey = entry?.apiKey.trim() ?? '';
		if (!entry || (!apiKey && !entry.apiKeySaved)) return;

		setSavingProviderId(providerId);
		setError(null);
		try {
			setSearchSettings(await window.search.saveEngine(providerId as SearchEngineId, { apiKey }));
			updateProviderEntry(providerId, {
				apiKey: '',
				apiKeySaved: true,
				...(apiKey ? { apiKeyHint: hint(apiKey) } : {}),
				editing: false,
			});
		} catch (err) {
			setError(getErrorMessage(err, t('settings.providers.errors.saveSearchKey')));
		} finally {
			setSavingProviderId(null);
		}
	};

	const resetProviderEntry = async (providerId: string, kind: ProviderKind): Promise<void> => {
		setSavingProviderId(providerId);
		setError(null);
		try {
			if (kind === 'search') {
				setSearchSettings(await window.search.removeEngine(providerId as SearchEngineId));
			} else {
				await window.provider.remove(providerId, kind);
			}
			if (providerId === CUSTOM_PROVIDER_ID) {
				setCustomProvider({
					apiKey: '',
					baseUrl: '',
					saved: false,
					hint: '',
					savedBaseUrl: '',
					editing: false,
				});
			} else {
				updateProviderEntry(providerId, {
					apiKey: '',
					apiKeySaved: false,
					editing: false,
					...(allCatalogItems(section).some(
						(item) => item.id === providerId && item.baseUrlSetting
					)
						? { baseUrl: '', savedBaseUrl: '' }
						: {}),
				});
			}
		} catch (err) {
			setError(getErrorMessage(err, t('settings.providers.errors.resetKey')));
		} finally {
			setSavingProviderId(null);
		}
	};

	const saveCustomProvider = async (): Promise<void> => {
		const apiKey = customProvider.apiKey.trim();
		const baseUrl = customProvider.baseUrl.trim();
		if ((!apiKey && !customProvider.saved) || !baseUrl) return;
		setSavingProviderId(CUSTOM_PROVIDER_ID);
		setError(null);
		try {
			const saved = await window.provider.set({ id: CUSTOM_PROVIDER_ID, kind: 'models', apiKey, baseUrl });
			if (!saved) return;
			setCustomProvider({
				apiKey: '',
				baseUrl,
				saved: true,
				hint: saved.hint ?? '',
				savedBaseUrl: baseUrl,
				editing: false,
			});
		} catch (err) {
			setError(getErrorMessage(err, t('settings.providers.errors.saveCustom')));
		} finally {
			setSavingProviderId(null);
		}
	};

	const isConnected = (provider: ProviderCatalogItem, kind: ProviderKind): boolean =>
		kind === 'search'
			? (searchSettings?.configured[provider.id as SearchEngineId] ?? false)
			: provider.authentication === 'account'
				? signedIn
				: (providerEntries.find((entry) => entry.providerId === provider.id)?.apiKeySaved ?? false);
	const connectedFirst = (
		catalog: readonly ProviderCatalogItem[],
		kind: ProviderKind
	): ProviderCatalogItem[] =>
		[...catalog].sort(
			(first, second) => Number(isConnected(second, kind)) - Number(isConnected(first, kind))
		);

	const renderProviderCard = (
		provider: ProviderCatalogItem,
		kind: ProviderKind,
		autoFocus = false
	): React.ReactElement => {
		const entry = providerEntries.find((item) => item.providerId === provider.id);
		const connected = isConnected(provider, kind);
		const keyless = provider.authentication === 'none';
		const signsIn = provider.authentication === 'eulogin';
		const account = provider.authentication === 'account';
		const editing =
			!signsIn &&
			!account &&
			((entry?.editing ?? false) || (loaded && !connected && !keyless && provider.supported));
		const savingThisProvider = savingProviderId === provider.id;
		const canSaveProvider =
			!!entry && !savingThisProvider && Boolean(entry.apiKey.trim() || entry.apiKeySaved);
		return (
			<Item
				key={provider.id}
				variant="ghost"
				size="md"
				className={cn(
					'min-w-0 gap-3 rounded-2xl px-3 py-2 hover:bg-muted/50 focus-within:bg-muted/50',
					!provider.supported && 'opacity-70'
				)}
			>
				<ProviderAvatar
					providerId={provider.id}
					name={provider.name}
					iconDarkUrl={provider.iconDarkUrl}
					iconLightUrl={provider.iconLightUrl}
					className="size-8 rounded-lg border-0 bg-muted/50 p-1"
				/>
				<ItemContent className="min-w-0 flex-1 flex-col items-start gap-0.5">
					<ItemTitle className="min-w-0 max-w-full truncate text-sm font-medium leading-tight">
						<h2>{provider.name}</h2>
					</ItemTitle>
					{connected || keyless || signsIn || account || !provider.apiConfigurationUrl ? (
						<p className="max-w-full truncate text-xs leading-tight text-muted-foreground">
							{t(
								connected
									? 'settings.providers.configured'
									: keyless
										? 'settings.providers.keyless'
										: 'settings.providers.notConfigured'
							)}
						</p>
					) : (
						<Button
							type="button"
							variant="link"
							size="xs"
							className="h-auto p-0"
							onClick={() => handleOpenProviderLink(provider)}
						>
							{t('settings.coding.getApiKey')}
							<ExternalLink aria-hidden="true" />
						</Button>
					)}
				</ItemContent>
				<ItemActions
					className={cn(
						'ml-auto flex-none justify-end gap-2',
						editing && 'w-full',
						editing && provider.baseUrlSetting && 'flex-wrap'
					)}
				>
					{editing ? (
						<>
							{provider.baseUrlSetting && (
								<div className="grid w-full gap-1.5">
									<Label htmlFor={`${provider.id}-base-url`}>{provider.baseUrlSetting.title}</Label>
									<Input
										id={`${provider.id}-base-url`}
										aria-describedby={
											provider.baseUrlSetting.description ? `${provider.id}-base-url-help` : undefined
										}
										autoComplete="off"
										className="h-8 min-w-0 text-xs"
										disabled={savingThisProvider}
										placeholder={provider.baseUrlSetting.examples?.[0]}
										value={entry?.baseUrl ?? ''}
										onChange={(event) => {
											updateProviderEntry(provider.id, { baseUrl: event.target.value });
											setError(null);
										}}
									/>
									{provider.baseUrlSetting.description && (
										<p id={`${provider.id}-base-url-help`} className="text-xs text-muted-foreground">
											{provider.baseUrlSetting.description}
										</p>
									)}
								</div>
							)}
							<Input
								aria-label={t('settings.providers.apiKeyLabel', { name: provider.name, defaultValue: '{{name}} API key' })}
								autoComplete="off"
								autoFocus={autoFocus}
								className="h-8 min-w-0 flex-1 rounded-md border-input bg-card px-2.5 text-xs font-semibold placeholder:text-muted-foreground"
								disabled={savingThisProvider}
								onChange={(event) => handleProviderApiKeyChange(provider.id, event.target.value)}
								onKeyDown={(event) => {
									if (event.key === 'Enter' && canSaveProvider) {
										void (kind === 'search'
											? saveSearchEntry(provider.id)
											: saveProviderEntry(provider.id, kind));
									}
								}}
								placeholder={
									entry?.apiKeySaved ? (entry.apiKeyHint ?? '************') : t('settings.providers.apiKeyPlaceholder')
								}
								spellCheck={false}
								type="password"
								value={entry?.apiKey ?? ''}
							/>
							{connected ? (
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={savingThisProvider}
									onClick={() =>
										updateProviderEntry(provider.id, {
											apiKey: '',
											baseUrl: entry?.savedBaseUrl,
											editing: false,
										})
									}
								>
									{t('common.cancel')}
								</Button>
							) : null}
							<Button
								type="button"
								size="sm"
								disabled={!canSaveProvider}
								onClick={() =>
									void (kind === 'search'
										? saveSearchEntry(provider.id)
										: saveProviderEntry(provider.id, kind))
								}
							>
								{savingThisProvider && <LoaderCircle className="size-3.5 animate-spin" />}
								{t('common.save')}
							</Button>
						</>
					) : !provider.supported ? (
						<Button type="button" variant="ghost" size="sm" disabled>
							{t('settings.providers.soon')}
						</Button>
					) : !connected ? (
						signsIn ? (
							<Button
								type="button"
								size="sm"
								disabled={savingThisProvider}
								onClick={() => void signIn(provider.id)}
							>
								{savingThisProvider && <LoaderCircle className="size-3.5 animate-spin" />}
								{t('settings.providers.euLogin')}
							</Button>
						) : account ? (
							<Button type="button" size="sm" onClick={() => setSignInOpen(true)}>
								{t('settings.providers.accountSignIn')}
							</Button>
						) : null
					) : account ? null : (
						<DropdownMenu>
							<DropdownMenuTrigger asChild>
								<Button
									variant="ghost"
									size="icon-sm"
									disabled={savingThisProvider}
									aria-label={t('settings.providers.options', { name: provider.name })}
								>
									<MoreHorizontal className="size-4" />
								</Button>
							</DropdownMenuTrigger>
							<DropdownMenuContent align="end">
								{signsIn ? (
									<DropdownMenuItem onSelect={() => void signIn(provider.id)}>
										{t('settings.providers.signInAgain')}
									</DropdownMenuItem>
								) : (
									<DropdownMenuItem
										onSelect={() => updateProviderEntry(provider.id, { editing: true, apiKey: '' })}
									>
										{t('settings.providers.editApiKey')}
									</DropdownMenuItem>
								)}
								<DropdownMenuItem onSelect={() => void resetProviderEntry(provider.id, kind)}>
									{t('settings.providers.reset')}
								</DropdownMenuItem>
							</DropdownMenuContent>
						</DropdownMenu>
					)}
				</ItemActions>
			</Item>
		);
	};

	const renderCustomProviderCard = (): React.ReactElement => {
		const connected = Boolean(customProvider.savedBaseUrl);
		const saving = savingProviderId === CUSTOM_PROVIDER_ID;
		const canSave = Boolean(
			(customProvider.apiKey.trim() || customProvider.saved) && customProvider.baseUrl.trim()
		);
		return (
			<Item
				variant="ghost"
				size="md"
				className="min-w-0 gap-3 rounded-2xl px-3 py-2 hover:bg-muted/50 focus-within:bg-muted/50"
			>
				<div className="w-full">
					<div className={cn('flex min-h-8 items-center gap-3', customProvider.editing && 'pb-3')}>
						<ProviderAvatar
							providerId={CUSTOM_PROVIDER_ID}
							name={t('settings.providers.customProvider')}
							className="size-8 rounded-lg border-0 bg-muted/50 p-1"
						/>
						<ItemContent className="min-w-0 flex-1 flex-col items-start gap-0.5">
							<ItemTitle className="min-w-0 max-w-full truncate text-sm font-medium leading-tight">
								<h3>{t('settings.providers.customProvider')}</h3>
							</ItemTitle>
							<p className="max-w-full truncate text-xs leading-tight text-muted-foreground">
								{t(
									connected ? 'settings.providers.configured' : 'settings.providers.notConfigured'
								)}
							</p>
						</ItemContent>
						<ItemActions className="ml-auto flex-none justify-end">
							{customProvider.editing ? null : !connected ? (
								<Button
									type="button"
									variant="ghost"
									size="sm"
									onClick={() => setCustomProvider((current) => ({ ...current, editing: true }))}
								>
									{t('settings.providers.localModels.connect')}
								</Button>
							) : (
								<DropdownMenu>
									<DropdownMenuTrigger asChild>
										<Button
											variant="ghost"
											size="icon-sm"
											disabled={saving}
											aria-label={t('settings.providers.options', { name: t('settings.providers.customProvider') })}
										>
											<MoreHorizontal className="size-4" />
										</Button>
									</DropdownMenuTrigger>
									<DropdownMenuContent align="end">
										<DropdownMenuItem
											onSelect={() =>
												setCustomProvider((current) => ({ ...current, apiKey: '', editing: true }))
											}
										>
											{t('settings.providers.localModels.edit')}
										</DropdownMenuItem>
										<DropdownMenuItem onSelect={() => void resetProviderEntry(CUSTOM_PROVIDER_ID, 'models')}>
											{t('settings.providers.reset')}
										</DropdownMenuItem>
									</DropdownMenuContent>
								</DropdownMenu>
							)}
						</ItemActions>
					</div>
					{customProvider.editing && (
						<div className="grid gap-3 pb-2">
							<div className="grid gap-1.5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-center">
								<Label htmlFor="local-model-url" className="sm:text-right">
									{t('settings.providers.localModels.url')}
								</Label>
								<Input
									id="local-model-url"
									autoComplete="off"
									className="h-8"
									disabled={saving}
									placeholder="http://localhost:8080/v1"
									spellCheck={false}
									value={customProvider.baseUrl}
									onChange={(event) =>
										setCustomProvider((current) => ({
											...current,
											baseUrl: event.target.value,
										}))
									}
								/>
							</div>
							<div className="grid gap-1.5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-center">
								<Label htmlFor="local-model-token" className="sm:text-right">
									{t('settings.providers.localModels.token')}
								</Label>
								<Input
									id="local-model-token"
									autoComplete="off"
									className="h-8"
									disabled={saving}
									placeholder={customProvider.saved ? customProvider.hint || '************' : t('settings.providers.localModels.token')}
									spellCheck={false}
									type="password"
									value={customProvider.apiKey}
									onChange={(event) =>
										setCustomProvider((current) => ({
											...current,
											apiKey: event.target.value,
										}))
									}
								/>
							</div>
							<div className="flex gap-2 sm:ml-[10.75rem] sm:justify-end">
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={saving}
									onClick={() =>
										setCustomProvider((current) => ({
											...current,
											apiKey: '',
											baseUrl: current.savedBaseUrl,
											editing: false,
										}))
									}
								>
									{t('common.cancel')}
								</Button>
								<Button
									type="button"
									size="sm"
									disabled={saving || !canSave}
									onClick={() => void saveCustomProvider()}
								>
									{saving ? <LoaderCircle className="size-3.5 animate-spin" /> : null}
									{t('common.save')}
								</Button>
							</div>
						</div>
					)}
				</div>
			</Item>
		);
	};

	const chatProviderIds = new Set([
		...modelsFor('llm').map((model) => model.provider.id),
		...providers().filter((provider) => provider.modelsUrl).map((provider) => provider.id),
	]);
	const modelCatalog =
		section === 'models'
			? actionableProviderCatalog().filter((provider) => chatProviderIds.has(provider.id))
			: actionableProviderCatalog();
	const orderedModelProviders = connectedFirst(
		[...modelCatalog].sort(
			(first, second) =>
				(first.order ?? Number.MAX_SAFE_INTEGER) - (second.order ?? Number.MAX_SAFE_INTEGER)
		),
		'models'
	);
	const firstToConnect = orderedModelProviders.find(
		(provider) => provider.authentication !== 'none' && !isConnected(provider, 'models')
	)?.id;
	const searchCatalog = connectedFirst(actionableSearchCatalog(), 'search');
	const databaseProviders = connectedFirst(databaseCatalog(enabledDatabaseIds), 'databases');
	const mcpCatalog = mcps();
	const catalogMcpIds = new Set(mcpCatalog.map((service) => service.id));
	const customMcpServers = Object.entries(mcpServers).filter(([id]) => !catalogMcpIds.has(id)) as [
		string,
		McpData,
	][];
	const saveCustomMcpServer = async (id: string, entry: McpData): Promise<void> => {
		await window.mcp.upsert(id, entry);
		await loadMcpServers();
		setAddingCustomMcp(false);
	};
	return (
		<SettingsPageShell className={embedded ? 'max-w-none p-0 sm:p-0' : undefined}>
			{!embedded && (
				<SettingsPageHeader
					title={t(section ? SECTION_HEADERS[section].titleKey : 'settings.tabs.providers')}
					description={t(
						section
							? SECTION_HEADERS[section].descriptionKey
							: 'settings.overview.descriptions.providers'
					)}
				/>
			)}
			{error && (
				<SettingsNotice variant="destructive" icon={AlertTriangle}>
					{error}
				</SettingsNotice>
			)}
			<SignIn open={signInOpen && !signedIn} onOpenChange={setSignInOpen} />
			{(section === 'models' ||
				(section === undefined && (!embedded || modelCatalog.length > 0))) && (
				<SettingsSection title={t('settings.overview.groups.mlModels')} hideTitle>
					{orderedModelProviders.length === 0 && embedded ? (
						<SettingsEmptyState
							icon={Plug}
							title={t('settings.providers.emptyModelsTitle')}
							description={t('settings.providers.emptyModelsDescription')}
						/>
					) : (
						<div className="-mx-4 grid grid-cols-1 gap-y-3 pb-4">
							{orderedModelProviders.map((provider) =>
								renderProviderCard(provider, 'models', provider.id === firstToConnect)
							)}
							{!embedded && renderCustomProviderCard()}
						</div>
					)}
				</SettingsSection>
			)}

			{section === 'databases' && (
				<SettingsSection title={t('settings.tabs.databases')}>
					{databaseProviders.length === 0 ? (
						<SettingsEmptyState
							icon={Database}
							title={t('settings.providers.emptyDatabaseTitle')}
							description={t('settings.providers.emptyDatabaseDescription')}
						/>
					) : (
						<div className="-mx-4 grid grid-cols-1 gap-y-3 pb-4">
							{databaseProviders.map((provider) => renderProviderCard(provider, 'databases'))}
						</div>
					)}
				</SettingsSection>
			)}

			{(section === undefined || section === 'search') &&
				(!embedded || searchCatalog.length > 0) && (
					<SettingsSection title={t('settings.providers.search')}>
						<div className="-mx-4 grid grid-cols-1 gap-y-3 pb-4">
							{searchCatalog.map((provider) => renderProviderCard(provider, 'search'))}
						</div>
					</SettingsSection>
				)}

			{(section === undefined || section === 'mcp') && mcpCatalog.length > 0 && (
				<SettingsSection title={t('settings.providers.defaultMcp')}>
					<div className="space-y-3 pb-4">
						{mcpCatalog.map((service) => (
							<McpCard key={`${service.provider.id}-${service.id}`} service={service} />
						))}
					</div>
				</SettingsSection>
			)}

			{section === 'mcp' && (
				<SettingsSection
					title={t('settings.providers.customMcp')}
					action={
						<Button
							variant="outline"
							size="sm"
							disabled={addingCustomMcp}
							onClick={() => setAddingCustomMcp(true)}
						>
							<Plus className="size-3.5" />
							{t('settings.providers.addCustomServer')}
						</Button>
					}
				>
					<div className="space-y-3 pb-4">
						{addingCustomMcp && (
							<Card size="sm" className="p-4!">
								<McpServerForm
									onSubmit={saveCustomMcpServer}
									onCancel={() => setAddingCustomMcp(false)}
								/>
							</Card>
						)}
						{!addingCustomMcp && customMcpServers.length === 0 && (
							<div className="px-0.5 text-13 text-muted-foreground">
								{t('settings.providers.noCustomMcp')}
							</div>
						)}
						{customMcpServers.map(([id, entry]) => (
							<CustomMcpCard
								key={id}
								id={id}
								entry={entry}
							/>
						))}
					</div>
				</SettingsSection>
			)}
		</SettingsPageShell>
	);
};

export default ProvidersPage;
