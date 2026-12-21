import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LOCK_IDLE_MINUTES, type LockState, type LockUpdate } from '@shared/lock';
import { Button } from '@/components/ui/button';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useLock } from '@/hooks/lock';
import { Passphrase } from '@/components/passphrase';
import {
	SettingsLoadingRows,
	SettingsNotice,
	SettingsPanel,
	SettingsRow,
} from '../../components';
import { EditDialog } from '../browser/EditDialog';

const ASK: Record<string, string> = {};

export function Lock(): React.JSX.Element {
	const { t } = useTranslation();
	const { state, failed, setState } = useLock();
	const [busy, setBusy] = useState(false);

	// Windows Hello availability is cached in main at start; re-check it when the page opens.
	useEffect(() => {
		let active = true;
		void window.app.refreshHello().then(
			(next) => {
				if (active) setState(next);
			},
			() => undefined
		);
		return () => {
			active = false;
		};
	}, [setState]);
	const [error, setError] = useState<string | null>(null);
	const [dialog, setDialog] = useState(false);
	const [pending, setPending] = useState<LockUpdate | null>(null);

	const run = async (action: () => Promise<LockState>): Promise<boolean> => {
		setBusy(true);
		setError(null);
		try {
			setState(await action());
			return true;
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : t('settings.privacy.lock.saveFailed'));
			return false;
		} finally {
			setBusy(false);
		}
	};

	const open = (): void => {
		setError(null);
		setDialog(true);
	};

	const minutes = (value: number): string =>
		value === 0
			? t('settings.privacy.lock.never')
			: t('settings.privacy.lock.minutes', { count: value });

	if (!state) {
		return failed ? (
			<SettingsNotice variant="destructive">{t('settings.privacy.lock.loadFailed')}</SettingsNotice>
		) : (
			<SettingsPanel>
				<SettingsLoadingRows />
			</SettingsPanel>
		);
	}

	return (
		<>
			<SettingsPanel>
				<SettingsRow
					title={t('settings.privacy.lock.title')}
					description={t('settings.privacy.lock.description')}
					actions={
						<Switch
							aria-label={t('settings.privacy.lock.title')}
							checked={state.enabled}
							disabled={busy}
							onCheckedChange={(enabled) => {
								if (enabled) open();
								else setPending({ enabled: false });
							}}
						/>
					}
				/>
				{state.enabled && (
					<>
						{state.touchIdAvailable && (
							<SettingsRow
								title={t('settings.privacy.lock.touchId')}
								description={t('settings.privacy.lock.touchIdDescription')}
								actions={
									<Switch
										aria-label={t('settings.privacy.lock.touchId')}
										checked={state.touchId}
										disabled={busy}
										onCheckedChange={(touchId) =>
											void run(() => window.app.setLock({ enabled: true, touchId }))
										}
									/>
								}
							/>
						)}
						{state.helloAvailable && (
							<SettingsRow
								title={t('settings.privacy.lock.hello')}
								description={t('settings.privacy.lock.helloDescription')}
								actions={
									<Switch
										aria-label={t('settings.privacy.lock.hello')}
										checked={state.hello}
										disabled={busy}
										onCheckedChange={(hello) =>
											void run(() => window.app.setLock({ enabled: true, hello }))
										}
									/>
								}
							/>
						)}
						<SettingsRow
							title={t('settings.privacy.lock.idle')}
							description={t('settings.privacy.lock.idleDescription')}
							actionClassName="w-auto justify-end"
							actions={
								<Select
									value={String(state.idleMinutes)}
									disabled={busy}
									onValueChange={(value) => {
										if (value !== null) {
											const update = { enabled: true, idleMinutes: Number(value) };
											if ((update.idleMinutes || Infinity) > (state.idleMinutes || Infinity)) {
												setPending(update);
											} else {
												void run(() => window.app.setLock(update));
											}
										}
									}}
								>
									<SelectTrigger
										size="sm"
										className="w-28 text-xs [&_svg]:size-3"
										aria-label={t('settings.privacy.lock.idle')}
									>
										<SelectValue>{minutes(state.idleMinutes)}</SelectValue>
									</SelectTrigger>
									<SelectContent>
										{LOCK_IDLE_MINUTES.map((value) => (
											<SelectItem key={value} value={String(value)}>
												{minutes(value)}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							}
						/>
						<SettingsRow
							title={t('settings.privacy.lock.change')}
							description={t('settings.privacy.lock.changeDescription')}
							actions={
								<Button type="button" variant="outline" disabled={busy} onClick={open}>
									{t('settings.privacy.lock.changeAction')}
								</Button>
							}
						/>
						<SettingsRow
							title={t('settings.privacy.lock.lockNow')}
							description={t('settings.privacy.lock.lockNowDescription')}
							actions={
								<Button
									type="button"
									variant="outline"
									disabled={busy}
									onClick={() => void run(() => window.app.lockNow())}
								>
									{t('settings.privacy.lock.lockNowAction')}
								</Button>
							}
						/>
					</>
				)}
			</SettingsPanel>
			{error && !dialog && <SettingsNotice variant="destructive">{error}</SettingsNotice>}
			<Passphrase open={dialog} onClose={() => setDialog(false)} onSaved={setState} />
			<EditDialog
				title={t('settings.privacy.lock.checkTitle')}
				fields={[{ name: 'current', label: t('settings.privacy.lock.current'), type: 'password' }]}
				values={pending ? ASK : null}
				onClose={() => setPending(null)}
				onSave={async (values) => {
					if (pending)
						setState(await window.app.setLock({ ...pending, current: values.current ?? '' }));
				}}
			/>
		</>
	);
}
