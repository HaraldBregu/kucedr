import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy, Eye, EyeOff, KeyRound, Pencil, Trash2, X } from '@kucedr/icons';
import type { BrowserLogin, BrowserPasswordStatus } from '@shared/browser_import';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
	SettingsEmptyState,
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
	SettingsSection,
} from '../../../components';
import { EditDialog } from '../EditDialog';
import { UNDO_MS } from '../undo';

const REVEAL_MS = 60_000;
const ASK = {};
const TOUCH_ON = { touch: 'yes' };
const TOUCH_OFF = { touch: 'no' };

function site(url: string): string {
	try {
		return new URL(url).host;
	} catch {
		return url;
	}
}

export default function BrowserPasswordsPage(): React.JSX.Element {
	const { t, i18n } = useTranslation();
	const [logins, setLogins] = useState<BrowserLogin[] | null>(null);
	const [status, setStatus] = useState<BrowserPasswordStatus | null>(null);
	const [query, setQuery] = useState('');
	const [editing, setEditing] = useState<{ id: string | null; values: Record<string, string> } | null>(null);
	const [never, setNever] = useState<string[]>([]);
	const [revealed, setRevealed] = useState<Record<string, string>>({});
	// An action that needs the app lock's passphrase first; Touch ID and Windows Hello ask in main.
	const [asking, setAsking] = useState<((passphrase?: string) => Promise<void>) | null>(null);
	const [askingPrimary, setAskingPrimary] = useState(false);
	// Setting up, changing or removing the primary password.
	const [primaryEditing, setPrimaryEditing] = useState<'set' | 'change' | 'remove' | null>(null);
	const [notice, setNotice] = useState('');
	const [error, setError] = useState('');
	const [undo, setUndo] = useState(false);
	const undoTimer = useRef(0);
	const reload = (): void => {
		void window.browserPane.passwordsList().then(setLogins);
		void window.browserPane.passwordsNever().then(setNever);
		void window.browserPane.passwordsStatus().then(setStatus);
	};
	useEffect(reload, []);
	useEffect(() => () => window.clearTimeout(undoTimer.current), []);
	useEffect(() => {
		if (!Object.keys(revealed).length) return;
		const timer = window.setTimeout(() => setRevealed({}), REVEAL_MS);
		return () => window.clearTimeout(timer);
	}, [revealed]);
	const needle = query.trim().toLowerCase();
	const shown = (logins ?? []).filter(
		(login) => !needle || login.url.toLowerCase().includes(needle) || login.username.toLowerCase().includes(needle)
	);
	const fail = (reason: unknown): void => setError(reason instanceof Error ? reason.message : String(reason));
	const checked = (action: (passphrase?: string) => Promise<void>): void => {
		setError('');
		setNotice('');
		void window.browserPane.passwordsStatus().then((current) => {
			if ((current.check === 'passphrase' || current.check === 'primary') && !current.verified) {
				setAskingPrimary(current.check === 'primary');
				setAsking(() => action);
			} else void action().catch(fail);
		}, fail);
	};
	const edit = (next: NonNullable<typeof editing>): void => {
		setError('');
		void window.browserPane.passwordsStatus().then((current) => {
			if (!current.primary.locked) return setEditing(next);
			checked(async (passphrase) => {
				await window.browserPane.passwordsUnlock(passphrase ?? null);
				reload();
				setEditing(next);
			});
		}, fail);
	};
	const remove = (id: string): void => {
		setError('');
		void window.browserPane
			.passwordsDelete(id)
			.then(() => {
				reload();
				setUndo(true);
				window.clearTimeout(undoTimer.current);
				undoTimer.current = window.setTimeout(() => setUndo(false), UNDO_MS);
			})
			.catch(fail);
	};
	const describe = (login: BrowserLogin): string =>
		[
			login.username || t('settings.browser.passwordsPage.noUsername'),
			revealed[login.id],
			login.lastUsed
				? t('settings.browser.passwordsPage.lastUsed', { date: new Date(login.lastUsed).toLocaleDateString(i18n.language) })
				: undefined,
		]
			.filter(Boolean)
			.join(' · ');

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.browser.passwordsPage.title')}
				description={t('settings.browser.passwordsPage.description')}
				action={
					<div className="flex gap-2">
						<Button type="button" variant="outline" onClick={() => edit({ id: null, values: { url: '', username: '', password: '' } })}>
							{t('settings.browser.passwordsPage.add')}
						</Button>
						{logins?.length ? (
							<>
								<Button
									type="button"
									variant="outline"
									onClick={() =>
										checked(async (passphrase) => {
											if (await window.browserPane.passwordsExport(passphrase))
												setNotice(t('settings.browser.passwordsPage.exported'));
										})
									}
								>
									{t('settings.browser.passwordsPage.export')}
								</Button>
								<Button
									type="button"
									variant="outline"
									onClick={() => void window.browserPane.passwordsClear().then((deleted) => deleted && reload())}
								>
									{t('settings.browser.passwordsClear')}
								</Button>
							</>
						) : null}
					</div>
				}
			/>
			{status ? (
				<p className="text-xs text-muted-foreground">
					{t('settings.browser.passwordsPage.status', { keystore: status.keystore })}
				</p>
			) : null}
			{status?.available ? (
				<SettingsPanel>
					<SettingsRow
						title={t('settings.browser.passwordsPage.primary')}
						description={
							status.primary.set
								? t(status.primary.locked ? 'settings.browser.passwordsPage.primaryLocked' : 'settings.browser.passwordsPage.primaryOpen')
								: t('settings.browser.passwordsPage.primaryOff')
						}
						actionClassName="w-auto justify-end gap-2"
						actions={
							status.primary.set ? (
								<>
									{!status.primary.locked ? (
										<Button
											type="button"
											variant="outline"
											size="sm"
											onClick={() =>
												void window.browserPane.passwordsLock().then(() => {
													setRevealed({});
													reload();
												}, fail)
											}
										>
											{t('settings.browser.passwordsPage.lockNow')}
										</Button>
									) : null}
									<Button type="button" variant="outline" size="sm" onClick={() => setPrimaryEditing('change')}>
										{t('settings.browser.passwordsPage.primaryChange')}
									</Button>
									<Button type="button" variant="outline" size="sm" onClick={() => setPrimaryEditing('remove')}>
										{t('settings.browser.passwordsPage.primaryRemove')}
									</Button>
								</>
							) : (
								<Button type="button" variant="outline" size="sm" onClick={() => setPrimaryEditing('set')}>
									{t('settings.browser.passwordsPage.primarySet')}
								</Button>
							)
						}
					/>
				</SettingsPanel>
			) : null}
			{undo ? (
				<SettingsNotice>
					<span className="flex flex-1 items-center justify-between gap-2">
						{t('settings.browser.passwordsPage.deleted')}
						<Button
							type="button"
							variant="link"
							size="sm"
							className="h-auto p-0"
							onClick={() => {
								setUndo(false);
								void window.browserPane.passwordsRestore().then(reload).catch(fail);
							}}
						>
							{t('settings.browser.passwordsPage.undo')}
						</Button>
					</span>
				</SettingsNotice>
			) : null}
			{notice ? <SettingsNotice autoDismiss>{notice}</SettingsNotice> : null}
			{error ? <SettingsNotice variant="destructive">{error}</SettingsNotice> : null}
			{logins?.length ? (
				<Input
					type="search"
					aria-label={t('common.search')}
					placeholder={t('settings.browser.passwordsPage.search')}
					value={query}
					onChange={(event) => setQuery(event.target.value)}
				/>
			) : null}
			<SettingsPanel>
				{logins !== null && shown.length === 0 ? (
					<SettingsEmptyState
						icon={KeyRound}
						title={logins.length ? t('settings.browser.noMatches') : t('settings.browser.passwordsPage.empty')}
					/>
				) : null}
				{shown.map((login) => (
					<SettingsRow
						key={login.id}
						title={site(login.url)}
						description={describe(login)}
						actionClassName="w-auto justify-end gap-1"
						actions={
							<>
								<Button
									type="button"
									variant="ghost"
									size="icon-sm"
									aria-label={t(revealed[login.id] ? 'settings.browser.passwordsPage.hide' : 'settings.browser.passwordsPage.show')}
									title={t(revealed[login.id] ? 'settings.browser.passwordsPage.hide' : 'settings.browser.passwordsPage.show')}
									onClick={() =>
										revealed[login.id]
											? setRevealed(({ [login.id]: _, ...rest }) => rest)
											: checked(async (passphrase) => {
													const password = await window.browserPane.passwordsReveal(login.id, passphrase);
													setRevealed((current) => ({ ...current, [login.id]: password }));
												})
									}
								>
									{revealed[login.id] ? <EyeOff /> : <Eye />}
								</Button>
								<Button
									type="button"
									variant="ghost"
									size="icon-sm"
									aria-label={t('settings.browser.passwordsPage.copy')}
									title={t('settings.browser.passwordsPage.copy')}
									onClick={() =>
										checked(async (passphrase) => {
											await window.browserPane.passwordsCopy(login.id, passphrase);
											setNotice(t('settings.browser.passwordsPage.copied'));
										})
									}
								>
									<Copy />
								</Button>
								<Button
									type="button"
									variant="ghost"
									size="icon-sm"
									aria-label={t('common.edit')}
									title={t('common.edit')}
									onClick={() =>
										edit({ id: login.id, values: { url: login.url, username: login.username, password: '' } })
									}
								>
									<Pencil />
								</Button>
								<Button
									type="button"
									variant="ghost"
									size="icon-sm"
									aria-label={t('common.delete')}
									title={t('common.delete')}
									onClick={() => remove(login.id)}
								>
									<Trash2 />
								</Button>
							</>
						}
					/>
				))}
			</SettingsPanel>
			{never.length ? (
				<SettingsSection
					title={t('settings.browser.passwordsPage.never')}
					description={t('settings.browser.passwordsPage.neverDescription')}
				>
					<SettingsPanel>
						{never.map((site) => (
							<SettingsRow
								key={site}
								title={site}
								actionClassName="w-auto justify-end"
								actions={
									<Button
										type="button"
										variant="ghost"
										size="icon-sm"
										aria-label={t('settings.browser.passwordsPage.neverRemove', { site })}
										title={t('settings.browser.passwordsPage.neverRemove', { site })}
										onClick={() => void window.browserPane.passwordsNeverRemove(site).then(reload)}
									>
										<X />
									</Button>
								}
							/>
						))}
					</SettingsPanel>
				</SettingsSection>
			) : null}
			<EditDialog
				title={t(editing?.id ? 'settings.browser.passwordsPage.edit' : 'settings.browser.passwordsPage.add')}
				description={editing?.id ? t('settings.browser.passwordsPage.editDescription') : undefined}
				fields={[
					{ name: 'url', label: t('settings.browser.passwordsPage.site'), type: 'url' },
					{ name: 'username', label: t('settings.browser.passwordsPage.username') },
					{
						name: 'password',
						label: t(editing?.id ? 'settings.browser.passwordsPage.password' : 'settings.browser.passwordsPage.passwordNew'),
						type: 'password',
						placeholder: editing?.id ? t('settings.browser.passwordsPage.passwordKeep') : undefined,
					},
				]}
				values={editing?.values ?? null}
				onClose={() => setEditing(null)}
				onSave={async (values) => {
					if (!editing) return;
					const change = { url: values.url ?? '', username: values.username ?? '', password: values.password ?? '' };
					await (editing.id ? window.browserPane.passwordsUpdate(editing.id, change) : window.browserPane.passwordsAdd(change));
					setRevealed({});
					reload();
				}}
			/>
			<EditDialog
				title={t('settings.browser.passwordsPage.checkTitle')}
				description={askingPrimary ? undefined : t('settings.browser.passwordsPage.checkDescription')}
				fields={[
					{
						name: 'passphrase',
						label: t(askingPrimary ? 'settings.browser.passwordsPage.primary' : 'settings.browser.passwordsPage.passphrase'),
						type: 'password',
					},
				]}
				values={asking ? ASK : null}
				onClose={() => setAsking(null)}
				onSave={async (values) => {
					await asking?.(values.passphrase ?? '');
					reload();
				}}
			/>
			<EditDialog
				title={t(`settings.browser.passwordsPage.primary${primaryEditing === 'set' ? 'Set' : primaryEditing === 'remove' ? 'Remove' : 'Change'}`)}
				description={primaryEditing === 'remove' ? undefined : t('settings.browser.passwordsPage.primaryWarning')}
				fields={[
					...(primaryEditing !== 'set'
						? [{ name: 'current', label: t('settings.browser.passwordsPage.primaryCurrent'), type: 'password' as const }]
						: status?.check === 'passphrase'
							? [{ name: 'current', label: t('settings.browser.passwordsPage.lockPassphrase'), type: 'password' as const }]
							: []),
					...(primaryEditing === 'remove'
						? []
						: [
								{ name: 'next', label: t('settings.browser.passwordsPage.primaryNew'), type: 'password' as const },
								{ name: 'confirm', label: t('settings.browser.passwordsPage.primaryConfirm'), type: 'password' as const },
								...(status?.touchIdAvailable
									? [
											{
												name: 'touch',
												label: t('settings.browser.passwordsPage.primaryTouch'),
												options: [
													{ value: 'yes', label: t('settings.browser.passwordsPage.primaryTouchYes') },
													{ value: 'no', label: t('settings.browser.passwordsPage.primaryTouchNo') },
												],
											},
										]
									: []),
							]),
				]}
				values={primaryEditing ? (status?.primary.touch === false && status.primary.set ? TOUCH_OFF : TOUCH_ON) : null}
				onClose={() => setPrimaryEditing(null)}
				onSave={async (values) => {
					if (primaryEditing !== 'remove' && values.next !== values.confirm)
						throw new Error(t('settings.browser.passwordsPage.primaryMismatch'));
					await window.browserPane.passwordsPrimarySet(
						values.current ?? '',
						primaryEditing === 'remove' ? null : (values.next ?? ''),
						values.touch !== 'no' && Boolean(status?.touchIdAvailable)
					);
					reload();
				}}
			/>
		</SettingsPageShell>
	);
}
