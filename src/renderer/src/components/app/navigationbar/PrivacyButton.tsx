import { useEffect, useState } from 'react';
import { ShieldCheck } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { MaskSettings } from '@shared/mask';
import type { CommandSites } from '@shared/sites';
import type { VaultState } from '@shared/vault';
import { Passphrase } from '@/components/passphrase';
import { Button, buttonVariants } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useLock } from '@/hooks/lock';
import { keepLessAvailable } from '@/lib/keep';
import { EditDialog } from '@/pages/settings/pages/browser/EditDialog';

const ASK: Record<string, string> = {};

export function PrivacyButton(): React.JSX.Element {
	const { t } = useTranslation();
	const title = t('navigationBar.privacy.title');
	const [open, setOpen] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [vault, setVault] = useState<VaultState | null>(null);
	const [mask, setMask] = useState<MaskSettings | null>(null);
	const [keepLess, setKeepLess] = useState<boolean | null>(null);
	const [sites, setSites] = useState<CommandSites | null>(null);
	const lock = useLock();
	const [passphrase, setPassphrase] = useState(false);
	const [off, setOff] = useState(false);

	useEffect(() => {
		if (!open) return;
		setError(null);
		void window.app.getVault().then(setVault, () => undefined);
		void window.app.getMask().then(setMask, () => undefined);
		void keepLessAvailable()
			.then((available) => (available ? window.app.getKeepLess() : null))
			.then(setKeepLess, () => undefined);
		void window.app.getSites().then(setSites, () => undefined);
	}, [open]);

	const run = async (action: () => Promise<unknown>): Promise<void> => {
		setBusy(true);
		setError(null);
		try {
			await action();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : t('navigationBar.privacy.saveFailed'));
		} finally {
			setBusy(false);
		}
	};

	const rows = [
		{
			id: 'privacy-lock',
			label: t('settings.privacy.lock.title'),
			checked: lock.state?.enabled ?? false,
			disabled: !lock.state,
			onChange: (enabled: boolean) => {
				setOpen(false);
				if (enabled) setPassphrase(true);
				else setOff(true);
			},
		},
		{
			id: 'privacy-encryption',
			label: t('settings.privacy.encryption.title'),
			description:
				vault && !vault.available ? t('settings.privacy.encryption.unavailable') : undefined,
			checked: vault?.enabled ?? false,
			disabled: !vault?.available,
			onChange: (enabled: boolean) => run(() => window.app.setVault(enabled).then(setVault)),
		},
		{
			id: 'privacy-personal',
			label: t('settings.privacy.personal.details'),
			checked: mask?.personal ?? false,
			disabled: !mask,
			onChange: (personal: boolean) =>
				mask && run(() => window.app.setMask({ ...mask, personal }).then(setMask)),
		},
		{
			id: 'privacy-keep',
			label: t('settings.privacy.keep.ask'),
			checked: keepLess ?? false,
			hidden: keepLess === null,
			onChange: (next: boolean) => run(() => window.app.setKeepLess(next).then(setKeepLess)),
		},
		{
			id: 'privacy-sites',
			label: t('settings.privacy.sites.strict'),
			checked: sites?.strict ?? false,
			disabled: !sites,
			onChange: (strict: boolean) =>
				sites && run(() => window.app.setSites({ ...sites, strict }).then(setSites)),
		},
	];

	return (
		<>
			<Popover open={open} onOpenChange={setOpen}>
				<Tooltip>
					<TooltipTrigger
						render={
							<PopoverTrigger asChild>
								<Button
									type="button"
									variant="ghost"
									size="icon"
									className="size-8 rounded-full"
									aria-label={title}
								>
									<ShieldCheck strokeWidth={1.8} />
								</Button>
							</PopoverTrigger>
						}
					/>
					<TooltipContent side="bottom">{title}</TooltipContent>
				</Tooltip>
				<PopoverContent align="end" className="flex w-80 flex-col gap-3">
					{rows.filter((row) => !row.hidden).map((row) => (
						<div key={row.id} className="flex items-center justify-between gap-4">
							<div className="flex flex-col gap-0.5">
								<Label htmlFor={row.id}>{row.label}</Label>
								{row.description && (
									<p className="text-xs text-muted-foreground">{row.description}</p>
								)}
							</div>
							<Switch
								id={row.id}
								checked={row.checked}
								disabled={busy || row.disabled}
								onCheckedChange={(checked) => void row.onChange?.(checked)}
							/>
						</div>
					))}
					{error && <p className="text-xs text-destructive">{error}</p>}
					<Link
						to="/settings/privacy"
						onClick={() => setOpen(false)}
						className={buttonVariants({ variant: 'outline', size: 'sm', className: 'mt-1' })}
					>
						{t('navigationBar.privacy.more')}
					</Link>
				</PopoverContent>
			</Popover>
			<Passphrase open={passphrase} onClose={() => setPassphrase(false)} onSaved={lock.setState} />
			<EditDialog
				title={t('settings.privacy.lock.checkTitle')}
				fields={[{ name: 'current', label: t('settings.privacy.lock.current'), type: 'password' }]}
				values={off ? ASK : null}
				onClose={() => setOff(false)}
				onSave={async (values) =>
					lock.setState(await window.app.setLock({ enabled: false, current: values.current ?? '' }))
				}
			/>
		</>
	);
}
