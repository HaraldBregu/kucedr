import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { ChannelInfo, ChannelsState } from '@shared/channel';
import { Switch } from '@/components/ui/switch';
import { SettingsSection } from '@/pages/settings/components';
import { ChannelPicks } from './Picks';
import { ChannelRows } from './Rows';

export function ChannelDetails({
	channel,
	name,
	last,
	run,
}: {
	readonly channel: ChannelInfo;
	readonly name: string;
	readonly last: boolean;
	readonly run: (action: () => Promise<ChannelsState | void>) => void;
}): ReactElement {
	const { t } = useTranslation();
	const ready = channel.settings.every((setting) => setting.set || !setting.required);

	return (
		<>
			<header className="flex items-start gap-3 px-3">
				<div className="min-w-0 flex-1 space-y-0.5">
					<h1 className="truncate text-lg font-medium leading-7 text-foreground">{name}</h1>
					<p className="text-sm text-muted-foreground">{channel.description}</p>
				</div>
				<Switch
					className="mt-1.5"
					checked={channel.enabled}
					disabled={!ready && !channel.enabled}
					aria-label={t('settings.channels.enable', { name })}
					onCheckedChange={(checked) => run(() => window.app.channelsEnable(channel.id, checked))}
				/>
			</header>
			<SettingsSection title={t('settings.title')}>
				<div>
					<ChannelRows key={channel.id} channel={channel} last={last} run={run} />
				</div>
			</SettingsSection>
			<SettingsSection title={t('settings.channels.toolsTitle')}>
				<div>
					<ChannelPicks channel={channel} run={run} />
				</div>
			</SettingsSection>
		</>
	);
}
