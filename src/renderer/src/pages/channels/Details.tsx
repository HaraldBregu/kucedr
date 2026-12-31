import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { ChannelInfo, ChannelsState } from '@shared/channel';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { BotRow } from '@/pages/home/bots/Row';
import { SettingsSection } from '@/pages/settings/components';
import { ChannelBot } from './Bot';
import { ChannelPicks } from './Picks';
import { ChannelRows } from './Rows';
import { ChannelRunner } from './Runner';

export function ChannelDetails({
	channel,
	state,
	name,
	run,
	add,
}: {
	readonly channel: ChannelInfo;
	readonly state: ChannelsState;
	readonly name: string;
	readonly run: (action: () => Promise<ChannelsState | void>) => void;
	// Adds another account of this chat app in place; without it the row leads to Settings, where one is added.
	readonly add?: () => void;
}): ReactElement {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const ready = channel.settings.every((setting) => setting.set || !setting.required);
	// A channel added to a chat app talks to a bot, which answers with its own model, tools and skills.
	const added = channel.id !== channel.plugin;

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
					<ChannelRows key={channel.id} channel={channel} run={run} />
					{added ? <ChannelBot channel={channel} state={state} run={run} /> : <ChannelRunner key={`${channel.id}-runner`} channel={channel} run={run} />}
					<BotRow title={t('settings.channels.another', { name: channel.title })} hint={t('settings.channels.anotherDescription', { name: channel.title })}>
						<Button variant="outline" size="sm" onClick={add ?? (() => navigate('/settings/channels'))}>
							{t(add ? 'settings.channels.add' : 'settings.channels.open')}
						</Button>
					</BotRow>
				</div>
			</SettingsSection>
			{added ? null : (
				<SettingsSection title={t('settings.channels.toolsTitle')}>
					<div>
						<ChannelPicks channel={channel} run={run} />
					</div>
				</SettingsSection>
			)}
		</>
	);
}
