import React, { useState } from 'react';
import { Fingerprint } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { LogoView } from '@/components/app/base/logo-view';
import { WindowControls } from '@/components/app/navigationbar/components/WindowControls';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { IS_MAC } from '@/lib/platform';

export function Screen({
	touchId,
	hello,
	reset,
}: {
	readonly touchId: boolean;
	readonly hello: boolean;
	readonly reset: boolean;
}): React.JSX.Element {
	const { t } = useTranslation();
	const [passphrase, setPassphrase] = useState('');
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');

	const run = async (attempt: () => Promise<unknown>): Promise<void> => {
		setBusy(true);
		setError('');
		try {
			await attempt();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : t('lock.failed'));
		} finally {
			setBusy(false);
		}
	};

	return (
		<main className="flex h-screen flex-col bg-background text-foreground">
			<div className="flex h-12 shrink-0 justify-end" style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}>
				{IS_MAC ? null : (
					<div className="h-full" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
						<WindowControls />
					</div>
				)}
			</div>
			<div className="flex flex-1 items-center justify-center p-6 pb-18">
				<div className="flex w-full max-w-xs flex-col items-center gap-6 text-center">
					<LogoView className="size-12 !bg-current dark:!bg-current" />
					<div className="grid gap-1">
						<h1 className="text-xl font-semibold">{t('lock.description')}</h1>
						<p className="text-sm text-muted-foreground">{t('lock.hint')}</p>
					</div>
					<form
						className="grid w-full gap-3"
						onSubmit={(event) => {
							event.preventDefault();
							void run(() => window.app.unlock(passphrase));
						}}
					>
						<Label htmlFor="lock-passphrase" className="sr-only">
							{t('lock.passphrase')}
						</Label>
						<Input
							id="lock-passphrase"
							type="password"
							autoComplete="current-password"
							placeholder={t('lock.passphrase')}
							aria-invalid={error ? true : undefined}
							aria-describedby={error ? 'lock-error' : undefined}
							value={passphrase}
							onChange={(event) => setPassphrase(event.target.value)}
						/>
						{error && (
							<p id="lock-error" role="alert" className="text-sm text-destructive">
								{error}
							</p>
						)}
						<Button type="submit" disabled={busy || !passphrase}>
							{t('lock.unlock')}
						</Button>
						{touchId && (
							<Button
								type="button"
								variant="ghost"
								disabled={busy}
								onClick={() => void run(() => window.app.unlockWithTouchId())}
							>
								<Fingerprint />
								{t('lock.touchId')}
							</Button>
						)}
						{hello && (
							<Button
								type="button"
								variant="ghost"
								disabled={busy}
								onClick={() => void run(() => window.app.unlockWithHello())}
							>
								<Fingerprint />
								{t('lock.hello')}
							</Button>
						)}
						{reset && (
							<Button
								type="button"
								variant="link"
								disabled={busy}
								onClick={() => void run(() => window.app.resetLock())}
							>
								{t('lock.forgot')}
							</Button>
						)}
					</form>
				</div>
			</div>
		</main>
	);
}
