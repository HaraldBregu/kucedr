import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { LockState } from '@shared/lock';
import { Button } from '@/components/ui/button';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useLock } from '@/hooks/lock';
import { SettingsField, SettingsNotice } from '@/pages/settings/components';

export function Passphrase({
	open,
	onClose,
	onSaved,
}: {
	open: boolean;
	onClose: () => void;
	onSaved: (state: LockState) => void;
}): React.JSX.Element {
	const { t } = useTranslation();
	const enabled = useLock().state?.enabled;
	const [current, setCurrent] = useState<string | null>(null);
	const [passphrase, setPassphrase] = useState('');
	const [confirm, setConfirm] = useState('');
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (!open) return;
		setCurrent(enabled ? '' : null);
		setPassphrase('');
		setConfirm('');
		setError(null);
	}, [open, enabled]);

	const submit = async (event: React.FormEvent): Promise<void> => {
		event.preventDefault();
		if (passphrase.length < 4) return setError(t('settings.privacy.lock.tooShort'));
		if (passphrase !== confirm) return setError(t('settings.privacy.lock.mismatch'));
		setBusy(true);
		setError(null);
		try {
			onSaved(
				await window.app.setLock({ enabled: true, passphrase, current: current ?? undefined })
			);
			onClose();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : t('settings.privacy.lock.saveFailed'));
		} finally {
			setBusy(false);
		}
	};

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (!next) onClose();
			}}
		>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{t('settings.privacy.lock.dialogTitle')}</DialogTitle>
					<DialogDescription>{t('settings.privacy.lock.dialogDescription')}</DialogDescription>
				</DialogHeader>
				<form className="space-y-4" onSubmit={(event) => void submit(event)}>
					{current !== null && (
						<SettingsField id="lock-current" label={t('settings.privacy.lock.current')}>
							<Input
								id="lock-current"
								type="password"
								autoFocus
								autoComplete="current-password"
								value={current}
								onChange={(event) => setCurrent(event.target.value)}
							/>
						</SettingsField>
					)}
					<SettingsField id="lock-passphrase" label={t('settings.privacy.lock.passphrase')}>
						<Input
							id="lock-passphrase"
							type="password"
							autoFocus={current === null}
							autoComplete="new-password"
							value={passphrase}
							onChange={(event) => setPassphrase(event.target.value)}
						/>
					</SettingsField>
					<SettingsField id="lock-confirm" label={t('settings.privacy.lock.confirm')}>
						<Input
							id="lock-confirm"
							type="password"
							autoComplete="new-password"
							value={confirm}
							onChange={(event) => setConfirm(event.target.value)}
						/>
					</SettingsField>
					{error && <SettingsNotice variant="destructive">{error}</SettingsNotice>}
					<DialogFooter>
						<Button type="button" variant="outline" onClick={onClose}>
							{t('common.cancel')}
						</Button>
						<Button type="submit" disabled={busy}>
							{t('common.save')}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
