import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { ChannelInfo, ChannelsState } from '@shared/channel';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BotRow } from '@/pages/home/bots/Row';

const NONE = 'none';

// The bot a channel added to a chat app talks to, by workspace; a bot that another channel of the same chat app talks to cannot be picked.
export function ChannelBot({
	channel,
	state,
	run,
}: {
	readonly channel: ChannelInfo;
	readonly state: ChannelsState;
	readonly run: (action: () => Promise<ChannelsState | void>) => void;
}): ReactElement {
	const { t } = useTranslation();
	const taken = new Set(state.channels.flatMap((item) => (item.plugin === channel.plugin && item.id !== channel.id && item.bot ? [item.bot.id] : [])));
	const workspaces = [...new Set(state.bots.map((bot) => bot.workspace))];
	return (
		<BotRow title={t('settings.channels.bot')} hint={t('settings.channels.botHint')}>
			<Select
				value={channel.bot?.id ?? NONE}
				onValueChange={(value) => value && run(() => window.app.channelsBot(channel.id, value === NONE ? null : value))}
			>
				<SelectTrigger className="w-auto max-w-64" aria-label={t('settings.channels.bot')}>
					<SelectValue>
						<span className="truncate">{channel.bot?.name ?? t('settings.channels.botNone')}</span>
					</SelectValue>
				</SelectTrigger>
				<SelectContent className="w-72">
					<SelectItem value={NONE}>{t('settings.channels.botNone')}</SelectItem>
					{workspaces.map((workspace) => (
						<SelectGroup key={workspace}>
							<SelectLabel>{workspace}</SelectLabel>
							{state.bots
								.filter((bot) => bot.workspace === workspace)
								.map((bot) => (
									<SelectItem key={bot.id} value={bot.id} disabled={taken.has(bot.id)}>
										<span className="max-w-56 truncate">{bot.name}</span>
									</SelectItem>
								))}
						</SelectGroup>
					))}
				</SelectContent>
			</Select>
		</BotRow>
	);
}
