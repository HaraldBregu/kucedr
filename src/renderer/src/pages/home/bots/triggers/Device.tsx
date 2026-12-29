import type { ReactElement } from 'react';
import { BatteryMedium, LockOpen, Sunrise, Wifi } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { BotTrigger } from '@shared/bot';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { BotRow } from '../Row';

type Device = Extract<BotTrigger, { kind: 'device' }>;

// A background task that starts on something the computer reports: which signal.
export function DeviceTrigger({ trigger, onChange }: { readonly trigger: Device; readonly onChange: (trigger: BotTrigger) => void }): ReactElement {
	const { t } = useTranslation();
	const signals = [
		{ on: 'wake', icon: Sunrise, label: t('bots.device.wake', 'Wakes') },
		{ on: 'unlock', icon: LockOpen, label: t('bots.device.unlock', 'Is unlocked') },
		{ on: 'online', icon: Wifi, label: t('bots.device.online', 'Is back online') },
		{ on: 'battery', icon: BatteryMedium, label: t('bots.device.battery', 'Goes on battery') },
	] as const;
	return (
		<BotRow
			title={t('bots.device.title', 'When the computer')}
			hint={t('bots.triggerDeviceHint', 'It runs only while the app is open, at most every 5 minutes. Unlocking and battery are not reported on Linux.')}
			below
		>
			<ToggleGroup
				type="single"
				variant="outline"
				value={trigger.on}
				aria-label={t('bots.device.title', 'When the computer')}
				className="flex-wrap justify-start gap-1.5"
				onValueChange={(value) => value && onChange({ kind: 'device', on: value as Device['on'] })}
			>
				{signals.map(({ on, icon: Icon, label }) => (
					<ToggleGroupItem
						key={on}
						value={on}
						className="h-7 gap-1.5 rounded-full px-3 text-xs text-muted-foreground data-[pressed]:border-primary data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
					>
						<Icon aria-hidden="true" />
						{label}
					</ToggleGroupItem>
				))}
			</ToggleGroup>
		</BotRow>
	);
}
