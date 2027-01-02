import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { ChevronRight, Globe } from '@kucedr/icons';
import type { BrowserConnections } from '@shared/browser';
import type {
	BrowserImportSummary,
	BrowserLibraryCounts,
	BrowserPasswordStatus,
	BrowserSource,
} from '@shared/browser_import';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
	SettingsNotice,
	SettingsEmptyState,
	SettingsLoadingRows,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
} from '../../components';
import { SearchRow } from './Search';
import VpnRow from './Vpn';
import { IS_MAC } from '@/lib/platform';

const KINDS = ['bookmarks', 'history', 'settings', 'signIns'] as const;
const PICKS_FILES_AND_FOLDERS_TOGETHER = IS_MAC;

export default function BrowserSettingsPage(): React.JSX.Element {
	const { t } = useTranslation();
	const { hash } = useLocation();
	const connectionsRow = useRef<HTMLSpanElement>(null);
	const [sources, setSources] = useState<BrowserSource[] | null>(null);
	const [looking, setLooking] = useState(!IS_MAC);
	const [skipped, setSkipped] = useState<string[]>([]);
	// Sign-ins are asked for on purpose: they are the most sensitive part of another browser.
	const [kinds, setKinds] = useState({ bookmarks: true, history: true, settings: true, signIns: false });
	const [oldProfile, setOldProfile] = useState(false);
	const [carried, setCarried] = useState<string | null>(null);
	const [counts, setCounts] = useState<BrowserLibraryCounts | null>(null);
	const [summary, setSummary] = useState<BrowserImportSummary | null>(null);
	const [busy, setBusy] = useState(false);
	const [passwords, setPasswords] = useState<BrowserPasswordStatus | null>(null);
	const [passwordAdded, setPasswordAdded] = useState<number | null>(null);
	const [passwordError, setPasswordError] = useState('');
	const [routes, setRoutes] = useState<BrowserConnections | null>(null);
	const [torFound, setTorFound] = useState<string | null | undefined>(undefined);
	const [routesNotice, setRoutesNotice] = useState<{ readonly error: boolean; readonly text: string } | null>(null);
	const [cursor, setCursor] = useState<boolean | null>(null);
	const [reopen, setReopen] = useState<boolean | null>(null);
	const host = (template: string): string => {
		try {
			return new URL(template).hostname.replace(/^www\./, '');
		} catch {
			return template;
		}
	};
	const look = useCallback((): void => {
		setLooking(true);
		void window.browserPane
			.sources()
			.then(setSources)
			.finally(() => setLooking(false));
	}, []);
	useEffect(() => {
		if (!IS_MAC) look();
		void window.browserPane.library().then(setCounts);
		void window.browserPane.passwordsStatus().then(setPasswords);
		void window.browserPane.connections().then(setRoutes);
		void window.browserPane.cursor().then(setCursor);
		void window.browserPane.reopenTabs().then(setReopen);
		void window.browserPane.agentProfile().then(setOldProfile);
	}, [look]);
	const connectionsLoaded = routes !== null;
	useEffect(() => {
		if (connectionsLoaded && hash === '#connections') {
			connectionsRow.current?.scrollIntoView({ block: 'start' });
		}
	}, [connectionsLoaded, hash]);
	const saveRoutes = async (): Promise<boolean> => {
		if (!routes) return false;
		try {
			await window.browserPane.connectionsSet(routes);
			setRoutesNotice({ error: false, text: t('settings.browser.connections.saved') });
			return true;
		} catch (cause) {
			setRoutesNotice({ error: true, text: cause instanceof Error ? cause.message : String(cause) });
			return false;
		}
	};
	const checkTor = async (): Promise<void> => {
		if (!(await saveRoutes())) return;
		setRoutesNotice(null);
		try {
			setTorFound(await window.browserPane.torFind());
		} catch (cause) {
			setRoutesNotice({ error: true, text: cause instanceof Error ? cause.message : String(cause) });
		}
	};
	const chosen = (sources ?? [])
		.filter((source) => !source.closed && !skipped.includes(source.id))
		.map((source) => source.id);
	const noKinds = !Object.values(kinds).some(Boolean);
	const run = async (work: () => Promise<BrowserImportSummary | null>): Promise<void> => {
		setBusy(true);
		try {
			const result = await work();
			if (result) setSummary(result);
			setCounts(await window.browserPane.library());
		} finally {
			setBusy(false);
		}
	};
	const pick = (folder: boolean): void =>
		void run(() => window.browserPane.importPicked({ folder, ...kinds, signIns: false }));
	const clear = async (work: () => Promise<boolean>): Promise<void> => {
		if (!(await work())) return;
		setCounts(await window.browserPane.library());
		setSummary(null);
	};

	return (
		<SettingsPageShell>
			<SettingsPageHeader title={t('settings.browser.title')} description={t('settings.browser.description')} />
			<SettingsPanel>
				<SettingsRow
					title={t('settings.browser.importTitle')}
					description={t(`settings.browser.${IS_MAC ? 'importDescriptionMac' : 'importDescription'}`)}
					actionClassName="w-auto justify-end gap-2"
					actions={
						<>
							{IS_MAC ? (
								<Button type="button" variant="outline" disabled={busy || looking} onClick={look}>
									{t('settings.browser.find')}
								</Button>
							) : null}
							<Button
								type="button"
								disabled={busy || looking || chosen.length === 0 || noKinds}
								onClick={() => void run(() => window.browserPane.importData({ sources: chosen, ...kinds }))}
							>
								{busy ? t('settings.browser.importing') : t('settings.browser.import')}
							</Button>
						</>
					}
				/>
				{looking ? <SettingsLoadingRows rows={2} /> : null}
				{!looking && sources?.length === 0 ? <SettingsEmptyState icon={Globe} title={t('settings.browser.noneTitle')} description={t('settings.browser.none')} /> : null}
				{sources?.map((source) => {
					const name = [source.app, source.profile].filter(Boolean).join(' — ');
					if (source.closed)
						return (
							<SettingsRow
								key={source.id}
								title={name}
								description={t('settings.browser.closed', { app: name })}
								actionClassName="w-auto justify-end"
								actions={
									<Button
										type="button"
										variant="outline"
										onClick={() => void window.app.openSystemPreference('FilesAndFolders')}
									>
										{t('settings.access.openMac')}
									</Button>
								}
							/>
						);
					return (
						<SettingsRow
							key={source.id}
							title={name}
							description={[
								[...source.kinds, ...(source.signIns ? (['signIns'] as const) : [])]
									.map((kind) => t(`settings.browser.${kind}`))
									.join(', '),
								t('settings.browser.used', { date: new Date(source.used).toLocaleDateString() }),
								source.folder,
							].join(' · ')}
							actionClassName="w-auto justify-end"
							actions={
								<Checkbox
									aria-label={name}
									checked={!skipped.includes(source.id)}
									onCheckedChange={(checked) =>
										setSkipped((current) =>
											checked ? current.filter((id) => id !== source.id) : [...current, source.id]
										)
									}
								/>
							}
						/>
					);
				})}
			</SettingsPanel>
			{oldProfile ? (
				<SettingsPanel>
					<SettingsRow
						title={t('settings.browser.oldProfile')}
						description={carried ?? t('settings.browser.oldProfileDescription')}
						actionClassName="w-auto justify-end gap-2"
						actions={
							<>
								<Button
									type="button"
									variant="outline"
									disabled={busy}
									onClick={() =>
										void window.browserPane.agentProfileCarry().then(
											(result) => setCarried(t('settings.browser.oldProfileDone', result)),
											(cause: unknown) => setCarried(cause instanceof Error ? cause.message : String(cause))
										)
									}
								>
									{t('settings.browser.oldProfileCarry')}
								</Button>
								<Button
									type="button"
									variant="outline"
									onClick={() => void window.browserPane.agentProfileDelete().then((deleted) => deleted && setOldProfile(false))}
								>
									{t('settings.browser.oldProfileDelete')}
								</Button>
							</>
						}
					/>
				</SettingsPanel>
			) : null}
			<SettingsPanel>
				<SettingsRow
					title={t('settings.browser.fromFile')}
					description={t('settings.browser.fromFileDescription')}
					actionClassName="w-auto justify-end gap-2"
					actions={
						PICKS_FILES_AND_FOLDERS_TOGETHER ? (
							<Button type="button" variant="outline" disabled={busy || noKinds} onClick={() => pick(false)}>
								{t('settings.browser.choose')}
							</Button>
						) : (
							<>
								<Button type="button" variant="outline" disabled={busy || noKinds} onClick={() => pick(false)}>
									{t('settings.browser.chooseFiles')}
								</Button>
								<Button type="button" variant="outline" disabled={busy || noKinds} onClick={() => pick(true)}>
									{t('settings.browser.chooseFolder')}
								</Button>
							</>
						)
					}
				/>
			</SettingsPanel>
			<SettingsPanel>
				{KINDS.map((kind) => (
					<SettingsRow
						key={kind}
						title={t(`settings.browser.${kind}`)}
						description={kind === 'signIns' ? t('settings.browser.signInsDescription') : undefined}
						actionClassName="w-auto justify-end"
						actions={
							<Checkbox
								aria-label={t(`settings.browser.${kind}`)}
								checked={kinds[kind]}
								onCheckedChange={(checked) => setKinds((current) => ({ ...current, [kind]: checked === true }))}
							/>
						}
					/>
				))}
			</SettingsPanel>
			{summary ? (
				<SettingsNotice variant={summary.errors.length ? 'destructive' : 'default'}>
					{[
						t('settings.browser.done', { bookmarks: summary.bookmarks, history: summary.history }),
						summary.signIns !== undefined ? t('settings.browser.signInsDone', { count: summary.signIns }) : '',
						summary.search ? t('settings.browser.searchSet', { host: host(summary.search) }) : '',
						...summary.errors,
					]
						.filter(Boolean)
						.join(' ')}
				</SettingsNotice>
			) : null}
			{passwordError ? <SettingsNotice variant="destructive">{passwordError}</SettingsNotice> : null}
			<SettingsPanel>
				<SettingsRow
					title={t('settings.browser.passwords')}
					description={
						passwords && !passwords.available
							? t('settings.browser.passwordsUnavailable')
							: t('settings.browser.passwordsDescription')
					}
					actionClassName="w-auto justify-end"
					actions={
						<Button
							type="button"
							variant="outline"
							disabled={busy || !passwords?.available}
							onClick={() => {
								setPasswordError('');
								void window.browserPane.passwordsImport().then(
									(added) => {
										if (added !== null) setPasswordAdded(added);
										void window.browserPane.passwordsStatus().then(setPasswords);
									},
									(cause: unknown) => setPasswordError(cause instanceof Error ? cause.message : String(cause))
								);
							}}
						>
							{t('settings.browser.passwordsImport')}
						</Button>
					}
				/>
				{passwords && passwords.count > 0 ? (
					<Link to="/settings/browser/passwords" className="block hover:bg-muted/40">
						<SettingsRow
							title={t('settings.browser.passwordsStored', { count: passwords.count })}
							description={
								passwordAdded !== null
									? t('settings.browser.passwordsAdded', { count: passwordAdded })
									: t('settings.browser.passwordsPage.description')
							}
							className="grid-cols-[minmax(0,1fr)_auto]"
							actionClassName="w-auto justify-end"
							actions={<ChevronRight className="size-4 text-muted-foreground" />}
						/>
					</Link>
				) : null}
				<Link to="/settings/browser/addresses" className="block hover:bg-muted/40">
					<SettingsRow
						title={t('settings.browser.addressesPage.title')}
						description={t('settings.browser.addressesPage.description')}
						className="grid-cols-[minmax(0,1fr)_auto]"
						actionClassName="w-auto justify-end"
						actions={<ChevronRight className="size-4 text-muted-foreground" />}
					/>
				</Link>
			</SettingsPanel>
			{counts ? (
				<SettingsPanel>
					{counts.bookmarks > 0 ? (
						<Link to="/settings/browser/bookmarks" className="block hover:bg-muted/40">
							<SettingsRow
								title={t('settings.browser.bookmarksPage.title')}
								description={t('settings.browser.bookmarksPage.count', { count: counts.bookmarks })}
								className="grid-cols-[minmax(0,1fr)_auto]"
								actionClassName="w-auto justify-end"
								actions={<ChevronRight className="size-4 text-muted-foreground" />}
							/>
						</Link>
					) : null}
					{counts.history > 0 ? (
						<Link to="/settings/browser/history" className="block hover:bg-muted/40">
							<SettingsRow
								title={t('settings.browser.historyPage.title')}
								description={t('settings.browser.historyPage.count', { count: counts.history })}
								className="grid-cols-[minmax(0,1fr)_auto]"
								actionClassName="w-auto justify-end"
								actions={<ChevronRight className="size-4 text-muted-foreground" />}
							/>
						</Link>
					) : null}
					<SettingsRow
						title={t('settings.browser.stored')}
						description={t('settings.browser.storedDescription', {
							bookmarks: counts.bookmarks,
							history: counts.history,
						})}
						actionClassName="w-auto justify-end gap-2"
						actions={
							<>
								<Button
									type="button"
									variant="outline"
									disabled={counts.history === 0}
									onClick={() => void clear(() => window.browserPane.historyClear())}
								>
									{t('settings.browser.clearHistory')}
								</Button>
								<Button
									type="button"
									variant="outline"
									disabled={counts.bookmarks === 0}
									onClick={() => void clear(() => window.browserPane.bookmarksClear())}
								>
									{t('settings.browser.deleteBookmarks')}
								</Button>
							</>
						}
					/>
					<SettingsRow
						title={t('settings.browser.siteData')}
						description={t('settings.browser.siteDataDescription')}
						actionClassName="w-auto justify-end"
						actions={
							<Button type="button" variant="outline" onClick={() => void window.browserPane.siteDataClear()}>
								{t('settings.browser.clearSiteData')}
							</Button>
						}
					/>
				</SettingsPanel>
			) : null}
			{cursor !== null ? (
				<SettingsPanel>
					{counts ? (
						<SearchRow
							search={counts.search}
							onChange={(search) => {
								setCounts({ ...counts, search });
								void window.browserPane.searchSet(search).catch(() => setCounts(counts));
							}}
						/>
					) : null}
					<SettingsRow
						title={t('settings.browser.cursor')}
						description={t('settings.browser.cursorDescription')}
						actionClassName="w-auto justify-end"
						actions={
							<Switch
								checked={cursor}
								onCheckedChange={(checked) => {
									setCursor(checked);
									void window.browserPane.cursorSet(checked).catch(() => setCursor(!checked));
								}}
								aria-label={t('settings.browser.cursor')}
							/>
						}
					/>
					{reopen !== null ? (
						<SettingsRow
							title={t('settings.browser.reopenTabs')}
							description={t('settings.browser.reopenTabsDescription')}
							actionClassName="w-auto justify-end"
							actions={
								<Switch
									checked={reopen}
									onCheckedChange={(checked) => {
										setReopen(checked);
										void window.browserPane.reopenTabsSet(checked).catch(() => setReopen(!checked));
									}}
									aria-label={t('settings.browser.reopenTabs')}
								/>
							}
						/>
					) : null}
				</SettingsPanel>
			) : null}
			{routes ? (
				<SettingsPanel>
					<SettingsRow
						title={
							<span ref={connectionsRow} className="block scroll-mt-14">
								{t('settings.browser.connections.title')}
							</span>
						}
						description={t('settings.browser.connections.description')}
					/>
					<SettingsRow
						title={t('settings.browser.connections.tor')}
						description={
							torFound === undefined
								? t('settings.browser.connections.torDescription')
								: torFound
									? t('settings.browser.connections.torFound', { address: torFound })
									: t('settings.browser.connections.torMissing')
						}
						actionClassName="w-auto justify-end gap-2"
						actions={
							<>
								<Input
									aria-label={t('settings.browser.connections.tor')}
									autoComplete="off"
									spellCheck={false}
									className="h-8 w-44 text-xs"
									placeholder={t('settings.browser.connections.automatic')}
									value={routes.tor}
									onChange={(event) => setRoutes({ ...routes, tor: event.target.value })}
								/>
								<Button type="button" variant="outline" onClick={() => void checkTor()}>
									{t('settings.browser.connections.check')}
								</Button>
							</>
						}
					/>
					<SettingsRow
						title={t('settings.browser.connections.proxy')}
						description={t('settings.browser.connections.proxyDescription')}
						actionClassName="w-auto justify-end"
						actions={
							<Input
								aria-label={t('settings.browser.connections.proxy')}
								autoComplete="off"
								spellCheck={false}
								className="h-8 w-56 text-xs"
								placeholder="socks5://127.0.0.1:1080"
								value={routes.proxy}
								onChange={(event) => setRoutes({ ...routes, proxy: event.target.value })}
							/>
						}
					/>
					<VpnRow />
					<SettingsRow
						title={t('settings.browser.connections.limits')}
						description={t('settings.browser.connections.limitsDescription')}
						actionClassName="w-auto justify-end"
						actions={
							<Button type="button" onClick={() => void saveRoutes()}>
								{t('settings.browser.connections.save')}
							</Button>
						}
					/>
				</SettingsPanel>
			) : null}
			{routesNotice ? (
				<SettingsNotice variant={routesNotice.error ? 'destructive' : 'default'}>{routesNotice.text}</SettingsNotice>
			) : null}
		</SettingsPageShell>
	);
}
