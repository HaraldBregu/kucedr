import React, { useEffect, useRef, useState } from 'react';
import { Plus, Trash2 } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { McpData } from '@shared/mcp_types';
import { findCatalogMcpService } from '@shared/mcp_catalog';
import { MCP_OAUTH_PORT } from '@shared/mcp_definitions';
import { mcps } from '@/lib/providers';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Item, ItemActions, ItemContent, ItemTitle } from '@/components/ui/item';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { SettingsRow } from '../../../components';
import { McpConfirm } from './Confirm';
import { McpOAuthButton } from './McpOAuthButton';
import { McpSecretInput } from './Secret';

type EnvVariable = {
	readonly key: string;
	readonly value: string;
};

function parseEnvEntries(env?: Readonly<Record<string, string>>): EnvVariable[] {
	return Object.entries(env ?? {}).map(([key, value]) => ({
		key,
		value,
	}));
}

function serializeEnvEntries(entries: readonly EnvVariable[]): Record<string, string> | undefined {
	const nextEnv: Record<string, string> = {};

	for (const entry of entries) {
		const key = entry.key.trim();
		if (!key) continue;
		nextEnv[key] = entry.value.trim();
	}

	return Object.keys(nextEnv).length > 0 ? nextEnv : undefined;
}

const TYPE_LABELS = { http: 'settings.mcp.form.remoteType', stdio: 'settings.mcp.form.localType' } as const;
const APPROVAL_LABELS = {
	default: 'settings.mcp.form.approvalDefault',
	always: 'settings.mcp.form.approvalAlways',
	never: 'settings.mcp.form.approvalNever',
} as const;
const ITEM_CLASS = 'border-b border-border/60 px-5 py-4';
const CONTROL_CLASS = 'h-8 w-full text-xs';
const CONTROL_ACTIONS_CLASS = 'ml-auto w-full flex-none justify-end sm:w-52';

function McpFormItem({
	title,
	description,
	children,
}: {
	readonly title: React.ReactNode;
	readonly description?: React.ReactNode;
	readonly children?: React.ReactNode;
}): React.JSX.Element {
	return (
		<Item variant="outline" size="md" className={ITEM_CLASS}>
			<ItemContent className="min-w-0 flex-col items-start gap-0.5">
				<ItemTitle>{title}</ItemTitle>
				<p className="text-xs leading-4 text-muted-foreground">{description}</p>
			</ItemContent>
			{children && <ItemActions className={CONTROL_ACTIONS_CLASS}>{children}</ItemActions>}
		</Item>
	);
}

export function McpServerForm({
	initial,
	onSubmit,
	onSignedIn,
}: {
	readonly initial?: { readonly id: string; readonly entry: McpData };
	readonly onSubmit: (id: string, entry: McpData) => Promise<void>;
	readonly onSignedIn?: () => void;
	readonly onCancel?: () => void;
}): React.JSX.Element {
	const { t } = useTranslation();
	const isEdit = Boolean(initial);
	const entry = initial?.entry;
	const [type, setType] = useState<McpData['type']>(entry?.type ?? 'http');
	const [id, setId] = useState(initial?.id ?? '');
	const [name, setName] = useState(entry?.name ?? '');
	const [url, setUrl] = useState(entry?.type === 'http' ? entry.url : '');
	const [address, setAddress] = useState(url);
	const [token, setToken] = useState(entry?.type === 'http' ? (entry.token ?? '') : '');
	const savedSettings = entry?.type === 'http' ? (entry.settings ?? {}) : {};
	const hints = entry?.type === 'http' ? (entry.hints ?? {}) : {};
	const [settings, setSettings] = useState<Record<string, string>>(savedSettings);
	const setSetting = (key: string, value: string): void =>
		setSettings((current) => ({ ...current, [key]: value }));
	const savedClientId = entry?.type === 'http' ? (entry.client_id ?? '') : '';
	const [typedClientId, setClientId] = useState<string>();
	const clientId = typedClientId ?? savedClientId;
	const [clientSecret, setClientSecret] = useState(
		entry?.type === 'http' ? (entry.client_secret ?? '') : ''
	);
	const [cleared, setCleared] = useState<{ token?: true; client_secret?: true }>({});
	const tokenHint = cleared.token ? undefined : hints.token;
	const secretHint = cleared.client_secret ? undefined : hints.client_secret;
	const clearToken = (): void => {
		setToken('');
		setCleared((current) => ({ ...current, token: true }));
	};
	const clearSecret = (): void => {
		setClientSecret('');
		setCleared((current) => ({ ...current, client_secret: true }));
	};
	const [command, setCommand] = useState(entry?.type === 'stdio' ? entry.command : '');
	const [args, setArgs] = useState(entry?.type === 'stdio' ? (entry.args?.join(' ') ?? '') : '');
	const [env, setEnv] = useState<EnvVariable[]>(
		entry?.type === 'stdio' ? parseEnvEntries(entry.env) : []
	);
	const [envKey, setEnvKey] = useState('');
	const [envValue, setEnvValue] = useState('');
	const [cwd, setCwd] = useState(entry?.type === 'stdio' ? (entry.cwd ?? '') : '');
	const [approval, setApproval] = useState<'default' | 'always' | 'never'>(
		entry?.require_approval ?? 'default'
	);
	const [error, setError] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);
	const initialized = useRef(false);
	const submitRef = useRef(onSubmit);
	const pending = useRef<(() => void) | null>(null);
	const sentUrl = useRef(url);
	const typing = useRef(false);
	const confirmed = useRef(false);
	const [asking, setAsking] = useState(false);

	useEffect(() => {
		submitRef.current = onSubmit;
	}, [onSubmit]);

	const serverId = id.trim().toLowerCase();
	const catalogService = type === 'http' ? findCatalogMcpService(url, mcps()) : undefined;
	const isGitHubRemote = Boolean(catalogService?.oauth?.credentials_required);
	const isGoogleRemote = Boolean(catalogService?.oauth?.client_id_setting);

	const buildEntry = (address = url): McpData => {
		const service = findCatalogMcpService(address, mcps());
		const google = Boolean(service?.oauth?.client_id_setting);
		const now = new Date().toISOString();
		const base = {
			name: name.trim() || undefined,
			require_approval: approval === 'default' ? undefined : approval,
			defer_loading: initial?.entry.defer_loading ?? true,
			enabled: initial ? (initial.entry.enabled ?? true) : type === 'http',
			created_at: initial?.entry.created_at ?? now,
			updated_at: now,
		};
		return type === 'http'
			? {
					...(initial?.entry.type === 'http' ? initial.entry : {}),
					...base,
					type: 'http',
					url: address.trim(),
					token: google ? undefined : token.trim() || (cleared.token ? '' : undefined),
					settings: service?.settings ? settings : undefined,
					client_id: google ? undefined : clientId.trim() || (savedClientId ? '' : undefined),
					client_secret: google
						? undefined
						: clientSecret.trim() || (cleared.client_secret ? '' : undefined),
				}
			: {
					...(initial?.entry.type === 'stdio' ? initial.entry : {}),
					...base,
					type: 'stdio',
					command: command.trim(),
					// ponytail: args split on whitespace; quoted arguments not supported
					args:
						entry?.type === 'stdio' && args === (entry.args?.join(' ') ?? '')
							? entry.args
							: args.trim()
								? args.trim().split(/\s+/)
								: undefined,
					env: serializeEnvEntries(env) ?? (entry?.type === 'stdio' && entry.env ? {} : undefined),
					cwd: cwd.trim() || undefined,
				};
	};

	const addEnvironmentVariable = (): void => {
		const nextKey = envKey.trim();
		if (!nextKey) return;
		setEnv((current) => [...current, { key: nextKey, value: envValue }]);
		setEnvKey('');
		setEnvValue('');
	};

	const removeEnvironmentVariable = (indexToRemove: number): void => {
		setEnv((current) => current.filter((_, index) => index !== indexToRemove));
	};

	const updateEnvironmentVariable = (indexToUpdate: number, patch: Partial<EnvVariable>): void => {
		setEnv((current) =>
			current.map((entry, index) => (index === indexToUpdate ? { ...entry, ...patch } : entry))
		);
	};

	const isValid = Boolean(serverId && (type === 'http' ? url.trim() : command.trim()));
	const save = async (address = url): Promise<void> => {
		if (!serverId || !(type === 'http' ? address : command).trim()) return;
		setSaving(true);
		setError(null);
		try {
			await submitRef.current(serverId, buildEntry(address));
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err));
		} finally {
			setSaving(false);
		}
	};

	const clearsValues = (): boolean =>
		entry?.type === 'stdio' &&
		!confirmed.current &&
		(command.trim() !== entry.command ||
			args !== (entry.args?.join(' ') ?? '') ||
			cwd.trim() !== (entry.cwd ?? '')) &&
		env.some(({ key, value }) => !value.trim() && Object.hasOwn(entry.env ?? {}, key.trim()));

	useEffect(() => {
		pending.current = null;
		if (!initialized.current) {
			initialized.current = true;
			return;
		}
		if (!isValid) return;
		const run = (): void => {
			if (clearsValues()) {
				setAsking(true);
				return;
			}
			pending.current = null;
			sentUrl.current = url;
			void save();
		};
		pending.current = run;
		if (typing.current) return;
		const timeout = window.setTimeout(run, url === sentUrl.current ? 500 : 0);
		return () => window.clearTimeout(timeout);
	}, [
		approval,
		args,
		cleared,
		typedClientId,
		clientSecret,
		command,
		cwd,
		env,
		id,
		isValid,
		name,
		settings,
		token,
		type,
		url,
	]);
	const leave = useRef<() => void>(() => undefined);
	useEffect(() => {
		leave.current = () => (address === url ? pending.current?.() : void save(address));
	});
	useEffect(() => () => leave.current(), []);

	// ponytail: OAuth needs the server in the store first, so persist before starting
	const persist = (): Promise<void> => submitRef.current(serverId, buildEntry());
	const signedIn = (): void => {
		setClientId((typed) => typed || undefined);
		setCleared((current) => (Object.keys(current).length > 0 ? {} : current));
		onSignedIn?.();
	};

	return (
		<div>
			<Item variant="outline" size="md" className={ITEM_CLASS}>
				<ItemContent className="min-w-0 flex-col items-start gap-0.5">
					<ItemTitle>
						<Label htmlFor="mcp-type">{t('settings.services.type', 'Type')}</Label>
					</ItemTitle>
					<p className="text-xs leading-4 text-muted-foreground">
						{t('settings.mcp.form.typeDescription', 'Choose a remote HTTP service or a local command.')}
					</p>
				</ItemContent>
				<ItemActions className={CONTROL_ACTIONS_CLASS}>
					<Select
						value={type}
						onValueChange={(value) => setType(value as McpData['type'])}
						disabled={isEdit}
					>
						<SelectTrigger id="mcp-type" size="sm" className="w-full">
						<SelectValue>{t(TYPE_LABELS[type])}</SelectValue>
						</SelectTrigger>
						<SelectContent>
						<SelectItem value="http">{t(TYPE_LABELS.http)}</SelectItem>
						<SelectItem value="stdio">{t(TYPE_LABELS.stdio)}</SelectItem>
						</SelectContent>
					</Select>
				</ItemActions>
			</Item>
			<Item variant="outline" size="md" className={ITEM_CLASS}>
				<ItemContent className="min-w-0 flex-col items-start gap-0.5">
					<ItemTitle>
						<Label htmlFor="mcp-id">ID</Label>
					</ItemTitle>
					<p className="text-xs leading-4 text-muted-foreground">
						{t('settings.mcp.form.idDescription', 'Use a unique identifier for this server.')}
					</p>
				</ItemContent>
				<ItemActions className={CONTROL_ACTIONS_CLASS}>
					<Input
						id="mcp-id"
						value={id}
						disabled={isEdit}
						onChange={(e) => setId(e.target.value)}
						placeholder="my-server"
						className={CONTROL_CLASS}
					/>
				</ItemActions>
			</Item>
			<Item variant="outline" size="md" className={ITEM_CLASS}>
				<ItemContent className="min-w-0 flex-col items-start gap-0.5">
					<ItemTitle>
						<Label htmlFor="mcp-name">{t('settings.scripts.name', 'Name')}</Label>
					</ItemTitle>
					<p className="text-xs leading-4 text-muted-foreground">
						{t('settings.mcp.form.nameDescription', 'Shown in the MCP servers list.')}
					</p>
				</ItemContent>
				<ItemActions className={CONTROL_ACTIONS_CLASS}>
					<Input
						id="mcp-name"
						value={name}
						onChange={(e) => setName(e.target.value)}
						placeholder={t('settings.mcp.form.namePlaceholder', 'My Server')}
						className={CONTROL_CLASS}
					/>
				</ItemActions>
			</Item>
			<Item variant="outline" size="md" className={ITEM_CLASS}>
				<ItemContent className="min-w-0 flex-col items-start gap-0.5">
					<ItemTitle>
						<Label htmlFor="mcp-approval">{t('settings.mcp.form.approval', 'Tool approval')}</Label>
					</ItemTitle>
					<p className="text-xs leading-4 text-muted-foreground">
						{t('settings.mcp.form.approvalDescription', 'Choose when Kucedr asks before using this server’s tools.')}
					</p>
				</ItemContent>
				<ItemActions className={CONTROL_ACTIONS_CLASS}>
					<Select
						value={approval}
						onValueChange={(value) => setApproval(value as 'default' | 'always' | 'never')}
					>
						<SelectTrigger id="mcp-approval" size="sm" className="w-full">
						<SelectValue>{t(APPROVAL_LABELS[approval])}</SelectValue>
						</SelectTrigger>
						<SelectContent>
						<SelectItem value="default">{t(APPROVAL_LABELS.default)}</SelectItem>
						<SelectItem value="always">{t(APPROVAL_LABELS.always)}</SelectItem>
						<SelectItem value="never">{t(APPROVAL_LABELS.never)}</SelectItem>
						</SelectContent>
					</Select>
				</ItemActions>
			</Item>
			{type === 'http' ? (
				<>
					<McpFormItem
						title={<Label htmlFor="mcp-url">{t('settings.mcp.form.serverUrl', 'Server URL')}</Label>}
						description={t('settings.mcp.form.serverUrlDescription', 'The MCP endpoint Kucedr connects to.')}
					>
						<Input
						id="mcp-url"
						value={address}
						onChange={(e) => setAddress(e.target.value)}
						onBlur={() => setUrl(address)}
						placeholder="https://example.com/mcp"
						className={CONTROL_CLASS}
						/>
					</McpFormItem>
					{Object.entries(catalogService?.settings?.inputSchema.properties ?? {}).map(
						([key, property]) => (
							<McpFormItem
								key={key}
								title={
									<Label htmlFor={`mcp-setting-${key}`}>
										{property.title ?? key}
										{catalogService?.settings?.inputSchema.required?.includes(key) ? ' *' : ''}
									</Label>
								}
								description={property.description}
							>
								{property.enum ? (
									<Select
										value={settings[key] ?? String(property.default ?? '')}
										onValueChange={(value) => setSetting(key, value ?? '')}
									>
										<SelectTrigger id={`mcp-setting-${key}`} size="sm" className="w-full">
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											{property.enum.map((option) => (
												<SelectItem key={option} value={option}>
													{option}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
								) : property.type === 'boolean' ? (
									<Switch
										id={`mcp-setting-${key}`}
										checked={(settings[key] ?? String(property.default ?? false)) === 'true'}
										onCheckedChange={(checked) => setSetting(key, String(checked))}
									/>
								) : (
									<Input
										id={`mcp-setting-${key}`}
										type={
											property.format === 'password'
												? 'password'
												: property.type === 'number' || property.type === 'integer'
													? 'number'
													: 'text'
										}
										value={settings[key] ?? ''}
										onChange={(e) => setSetting(key, e.target.value)}
										placeholder={
											hints[key] ?? (savedSettings[key] === '' ? '************' : String(property.default ?? ''))
										}
										autoComplete="off"
										className={CONTROL_CLASS}
									/>
								)}
							</McpFormItem>
						)
					)}
					{isGitHubRemote ? (
						<McpFormItem
							title={<Label htmlFor="mcp-token">{t('settings.mcp.form.githubToken', 'GitHub personal access token')}</Label>}
							description={t('settings.mcp.form.githubTokenDescription', 'GitHub needs a personal access token, or your own OAuth client under Advanced.')}
						>
							<div className="flex w-full flex-col items-stretch gap-2">
								<McpSecretInput
									id="mcp-token"
									value={token}
									hint={tokenHint}
									clearLabel={t('settings.mcp.clearToken')}
									onChange={setToken}
									onClear={clearToken}
								/>
								<Button
									type="button"
									variant="outline"
									size="sm"
									onClick={() =>
										void window.app.openExternalUrl(
											'https://github.com/settings/personal-access-tokens/new'
										)
									}
								>
									{t('settings.mcp.form.githubTokenCreate', 'Create GitHub token')}
								</Button>
								{isEdit && isValid && clientId.trim() && (
									<McpOAuthButton id={serverId} saved={entry} beforeStart={persist} onDone={signedIn} />
								)}
							</div>
						</McpFormItem>
					) : catalogService?.authentication === 'api-key' ? null : isEdit && isValid ? (
						<McpFormItem title={t('settings.integrations.authentication', 'Authentication')} description={t('settings.mcp.form.oauthDescription', 'Connect this server with OAuth.')}>
							<McpOAuthButton id={serverId} saved={entry} beforeStart={persist} onDone={signedIn} />
						</McpFormItem>
					) : (
						<McpFormItem
							title={t('settings.integrations.authentication', 'Authentication')}
							description={t('settings.mcp.form.oauthSaveFirst', 'Save the server before connecting with OAuth.')}
						/>
					)}
					{!isGoogleRemote && (
						<details className="p-4">
							<summary className="cursor-pointer text-13 text-muted-foreground">
								{t('settings.models.details.advanced', 'Advanced')}
							</summary>
							<div className="mt-3 divide-y divide-border/60 border-y border-border/60">
								<p className="text-xs text-muted-foreground">
									{t('settings.mcp.form.callback', {
										url: `http://127.0.0.1:${MCP_OAUTH_PORT}/oauth/callback`,
										defaultValue:
											'The default OAuth callback is {{url}}. Register this URL if your authorization server requires it. To use another loopback URL, set CLIENT_REDIRECT_URL in .env and restart Kucedr.',
									})}
								</p>
								{!isGitHubRemote && (
									<SettingsRow
										className="after:hidden! px-0!"
										title={<Label htmlFor="mcp-token">{t('settings.mcp.form.accessToken', 'Access token (optional)')}</Label>}
										actions={
											<McpSecretInput
												id="mcp-token"
												value={token}
												hint={tokenHint}
												clearLabel={t('settings.mcp.clearToken')}
												onChange={setToken}
												onClear={clearToken}
											/>
										}
									/>
								)}
								<>
									<SettingsRow
										className="after:hidden! px-0!"
										title={<Label htmlFor="mcp-client-id">{t('settings.mcp.form.clientId', 'Client ID (optional)')}</Label>}
										actions={
											<Input
												id="mcp-client-id"
												value={clientId}
												onChange={(e) => setClientId(e.target.value)}
												autoComplete="off"
												className="h-8 w-full text-xs sm:w-52"
											/>
										}
									/>
									<SettingsRow
										className="after:hidden! px-0!"
										title={<Label htmlFor="mcp-client-secret">{t('settings.mcp.form.clientSecret', 'Client secret (optional)')}</Label>}
										actions={
											<McpSecretInput
												id="mcp-client-secret"
												value={clientSecret}
												hint={secretHint}
												clearLabel={t('settings.mcp.clearSecret')}
												onChange={setClientSecret}
												onClear={clearSecret}
											/>
										}
									/>
								</>
							</div>
						</details>
					)}
				</>
			) : (
				<div
					onFocus={(event) => {
						typing.current = event.target instanceof HTMLInputElement;
					}}
					onBlur={(event) => {
						const { activeElement } = document;
						if (event.currentTarget.contains(event.relatedTarget) || event.currentTarget.contains(activeElement)) return;
						typing.current = false;
						pending.current?.();
					}}
				>
					<McpFormItem
						title={<Label htmlFor="mcp-command">{t('settings.mcp.form.command', 'Command')}</Label>}
					>
						<Input
							id="mcp-command"
							value={command}
							onChange={(e) => setCommand(e.target.value)}
							placeholder="npx"
							autoComplete="off"
							className={CONTROL_CLASS}
						/>
					</McpFormItem>
					<McpFormItem
						title={<Label htmlFor="mcp-args">{t('settings.mcp.form.argsOptional', 'Arguments (optional)')}</Label>}
					>
						<Input
							id="mcp-args"
							value={args}
							onChange={(e) => setArgs(e.target.value)}
							placeholder="-y @modelcontextprotocol/server-filesystem /tmp"
							autoComplete="off"
							className={CONTROL_CLASS}
						/>
					</McpFormItem>
					<McpFormItem
						title={<Label htmlFor="mcp-env-key">{t('settings.mcp.form.envOptional', 'Environment variables (optional)')}</Label>}
					>
						<div className="grid w-full gap-2">
							{env.map((entry, index) => (
								<div
									key={`${entry.key}-${index}`}
									className="grid grid-cols-[1fr_1fr_auto] gap-2"
								>
									<Input
										id={`mcp-env-key-${index}`}
										aria-label={t('settings.mcp.form.envKey', 'Key')}
										value={entry.key}
										onChange={(e) => updateEnvironmentVariable(index, { key: e.target.value })}
										autoComplete="off"
										placeholder="KEY"
										spellCheck={false}
									/>
									<Input
										id={`mcp-env-value-${index}`}
										aria-label={t('settings.mcp.form.envValue', 'Value')}
										value={entry.value}
										onChange={(e) => updateEnvironmentVariable(index, { value: e.target.value })}
										autoComplete="off"
										placeholder="VALUE"
										spellCheck={false}
									/>
									<div className="flex items-end">
										<Button
											type="button"
											variant="ghost"
											size="icon-sm"
											className="h-8 w-8"
											aria-label={
												entry.key
													? t('settings.mcp.form.removeVariableNamed', { name: entry.key, defaultValue: 'Remove {{name}} variable' })
													: t('settings.mcp.form.removeVariable', 'Remove environment variable')
											}
											onClick={() => removeEnvironmentVariable(index)}
										>
											<Trash2 className="size-3.5" />
										</Button>
									</div>
								</div>
							))}
							<div className="mt-1 grid grid-cols-[1fr_1fr_auto] gap-2">
								<Input
									id="mcp-env-key"
									aria-label={t('settings.mcp.form.envOptional', 'Environment variables (optional)')}
									value={envKey}
									onChange={(e) => setEnvKey(e.target.value)}
									placeholder="KEY"
									autoComplete="off"
									spellCheck={false}
								/>
								<Input
									id="mcp-env-value"
									aria-label={t('settings.mcp.form.envValue', 'Value')}
									value={envValue}
									onChange={(e) => setEnvValue(e.target.value)}
									placeholder="VALUE"
									autoComplete="off"
									spellCheck={false}
									onKeyDown={(event) => {
										if (event.key === 'Enter') {
											event.preventDefault();
											addEnvironmentVariable();
										}
									}}
								/>
								<div className="flex items-end">
									<Button
										type="button"
										size="sm"
										className="h-8"
										disabled={!envKey.trim()}
										onClick={addEnvironmentVariable}
										aria-label={t('settings.mcp.form.addVariable', 'Add environment variable')}
									>
										<Plus className="size-3.5" />
										{t('settings.permissions.add', 'Add')}
									</Button>
								</div>
							</div>
						</div>
					</McpFormItem>
					<McpFormItem
						title={<Label htmlFor="mcp-cwd">{t('settings.mcp.form.cwdOptional', 'Working directory (optional)')}</Label>}
					>
						<Input
							id="mcp-cwd"
							value={cwd}
							onChange={(e) => setCwd(e.target.value)}
							placeholder="/path/to/server"
							autoComplete="off"
							className={CONTROL_CLASS}
						/>
					</McpFormItem>
				</div>
			)}
			{entry?.type === 'stdio' && Object.values(entry.env ?? {}).includes('') && (
				<McpConfirm
					open={asking}
					waits={() => pending.current !== null && clearsValues()}
					onCancel={() => {
						setAsking(false);
						setCommand(entry.command);
						setArgs(entry.args?.join(' ') ?? '');
						setCwd(entry.cwd ?? '');
					}}
					onConfirm={() => {
						confirmed.current = true;
						pending.current = null;
						setAsking(false);
						void save();
					}}
				/>
			)}

			{type === 'stdio' && (
				<p className="text-13 text-muted-foreground">
					{t('settings.mcp.form.localWarning', "Saved local MCP commands run with your desktop account's privileges. Tool approvals apply after the server launches.")}
				</p>
			)}
			{error && <p className="text-13 text-destructive">{error}</p>}

			{saving && <p className="px-5 py-3 text-xs text-muted-foreground">{t('settings.mcp.saving', 'Saving…')}</p>}
		</div>
	);
}
