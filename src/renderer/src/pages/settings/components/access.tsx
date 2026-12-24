import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Folder, RotateCcw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { IS_MAC } from '@/lib/platform';
import { SYSTEM_GRANTS, type GrantId, type GrantStatus, type SystemGrant } from './grants';
import { SettingsNotice, SettingsPanel, SettingsRow } from './index';

export function SystemAccess({
	ids,
	folders,
}: {
	readonly ids?: readonly GrantId[];
	readonly folders?: boolean;
}): React.JSX.Element {
	const { t } = useTranslation();
	const [statuses, setStatuses] = useState<Partial<Record<GrantId, GrantStatus>>>({});
	const [sent, setSent] = useState<readonly GrantId[]>([]);
	const [error, setError] = useState('');
	const grants = SYSTEM_GRANTS.filter((grant) => !ids || ids.includes(grant.id));
	const reopen =
		IS_MAC &&
		grants.some(
			({ id }) => id !== 'notifications' && sent.includes(id) && statuses[id] === 'denied'
		);

	useEffect(() => {
		const read = (): void => {
			for (const { id, read: status } of SYSTEM_GRANTS)
				void status()
					.catch((): GrantStatus => 'unknown')
					.then((next) => setStatuses((current) => ({ ...current, [id]: next })));
		};
		read();
		window.addEventListener('focus', read);
		return () => window.removeEventListener('focus', read);
	}, []);

	const fail = (cause: unknown): void =>
		setError(cause instanceof Error ? cause.message : String(cause));

	const ask = ({ id, tellsRefusal, ask: request }: SystemGrant): void => {
		setError('');
		if (!tellsRefusal) {
			setSent((current) => [...current, id]);
			setStatuses((current) => ({ ...current, [id]: 'unknown' }));
		}
		void request()
			.then((next) => setStatuses((current) => ({ ...current, [id]: next })))
			.catch(fail);
	};

	const open = ({ id, pane }: SystemGrant): void => {
		setError('');
		setSent((current) => [...current, id]);
		void window.app.openSystemPreference(pane).catch(fail);
	};

	const description = ({ id }: SystemGrant): string => {
		if (IS_MAC && statuses[id] === 'restricted') return t('settings.access.restricted');
		if ((id === 'notifications' || id === 'network') && sent.includes(id) && statuses[id] !== 'granted')
			return t(`settings.access.${id}Asked`);
		return t(`settings.access.items.${id}.description`);
	};

	const actions = (grant: SystemGrant): React.JSX.Element | null => {
		const status = statuses[grant.id];
		if (!status) return null;
		if (status === 'granted')
			return <Badge variant="secondary">{t('settings.access.allowed')}</Badge>;
		if (status === 'restricted' && IS_MAC)
			return <Badge variant="outline">{t('settings.access.blocked')}</Badge>;
		const blocked = grant.tellsRefusal && (status === 'denied' || status === 'restricted');
		const manual = blocked || sent.includes(grant.id);
		const label = manual
			? t(IS_MAC ? 'settings.access.openMac' : 'settings.access.openWindows')
			: t('settings.access.allow');
		return (
			<>
				{blocked && <Badge variant="outline">{t('settings.access.blocked')}</Badge>}
				<Button
					type="button"
					variant="outline"
					size="xs"
					aria-label={`${label} ${t(`settings.access.items.${grant.id}.title`)}`}
					onClick={() => (manual ? open(grant) : ask(grant))}
				>
					{label}
				</Button>
			</>
		);
	};

	return (
		<div className="flex flex-col gap-2.5" aria-live="polite">
			{error && (
				<SettingsNotice variant="destructive" icon={AlertTriangle}>
					{error}
				</SettingsNotice>
			)}
			<SettingsPanel>
				{grants.map((grant) => (
					<SettingsRow
						key={grant.id}
						icon={grant.icon}
						title={t(`settings.access.items.${grant.id}.title`)}
						description={description(grant)}
						actions={actions(grant)}
					/>
				))}
				{reopen && (
					<SettingsRow
						icon={RotateCcw}
						title={t('settings.access.reopenTitle')}
						description={t('settings.access.reopenDescription')}
						actions={
							<Button
								type="button"
								variant="outline"
								size="xs"
								onClick={() => void window.app.restart().catch(fail)}
							>
								{t('settings.access.reopen')}
							</Button>
						}
					/>
				)}
				{IS_MAC && folders && (
					<SettingsRow
						icon={Folder}
						title={t('settings.access.items.folders.title')}
						description={t('settings.access.items.folders.description')}
						actions={
							<Button
								type="button"
								variant="outline"
								size="xs"
								aria-label={`${t('settings.access.openMac')} ${t('settings.access.items.folders.title')}`}
								onClick={() => void window.app.openSystemPreference('FilesAndFolders').catch(fail)}
							>
								{t('settings.access.openMac')}
							</Button>
						}
					/>
				)}
			</SettingsPanel>
			{IS_MAC && !ids && (
				<p className="px-3 text-xs leading-4 text-muted-foreground">{t('settings.access.later')}</p>
			)}
		</div>
	);
}
