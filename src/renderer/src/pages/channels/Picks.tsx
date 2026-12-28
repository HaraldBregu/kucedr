import { useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { ChannelInfo, ChannelPicks as Picks, ChannelsState } from '@shared/channel';
import type { SkillInfo } from '@shared/skills_types';
import { loadable } from '@/lib/loadable';
import { Picker, type PickerGroup } from '@/pages/home/bots/Picker';
import { BotRow } from '@/pages/home/bots/Row';
import { mcpGroups } from '@/pages/home/bots/servers';
import { CHANNEL_TOOLS } from './tools';

const toggled = (current: readonly string[], ids: readonly string[], on: boolean): string[] =>
	on ? [...new Set([...current, ...ids])] : current.filter((id) => !ids.includes(id));

export function ChannelPicks({
	channel,
	run,
}: {
	readonly channel: ChannelInfo;
	readonly run: (action: () => Promise<ChannelsState | void>) => void;
}): ReactElement {
	const { t } = useTranslation();
	const [installed, setInstalled] = useState<SkillInfo[]>([]);
	const [servers, setServers] = useState<PickerGroup[]>([]);
	useEffect(() => {
		void window.skills
			.list()
			.then((items) => setInstalled(loadable(items).filter((skill, index, all) => all.findIndex((other) => other.name === skill.name) === index)))
			.catch(() => setInstalled([]));
		void mcpGroups()
			.then(setServers)
			.catch(() => setServers([]));
	}, []);

	const { without = [], skills, mcp } = channel.picks;
	const save = (next: Picks): void => run(() => window.app.channelsPicks(channel.id, { ...channel.picks, ...next }));
	const names = installed.map((skill) => skill.name);
	const listed = servers.flatMap((server) => server.items.map((item) => item.id));
	return (
		<>
			<BotRow title={t('settings.cron.form.skills')} hint={t('settings.channels.skillsDescription')}>
				<Picker
					label={t('settings.cron.form.skills')}
					search={8}
					groups={[{ title: t('settings.cron.form.skills'), items: installed.map((skill) => ({ id: skill.name, label: skill.name, description: skill.description })) }]}
					selected={[...(skills ?? names)]}
					onToggle={(ids, on) => save({ skills: toggled(skills ?? names, ids, on) })}
				/>
			</BotRow>
			<BotRow title={t('settings.cron.form.tools')} hint={t('settings.channels.toolsDescription')}>
				<Picker
					label={t('settings.cron.form.tools')}
					search={8}
					groups={[
						{
							title: t('settings.cron.form.tools'),
							items: CHANNEL_TOOLS.map((tool) => ({
								id: tool.id,
								label: t(`agentTools.names.${tool.name}`, { defaultValue: tool.name }),
								description: t(tool.id === 'search_web' ? 'agentTools.searchesWeb' : `agentTools.descriptions.${tool.id}`, { defaultValue: tool.description }),
							})),
						},
					]}
					selected={CHANNEL_TOOLS.map((tool) => tool.id).filter((id) => !without.includes(id))}
					onToggle={(ids, on) => save({ without: toggled(without, ids, !on) })}
				/>
			</BotRow>
			{servers.length > 0 && (
				<BotRow title={t('settings.cron.form.mcp')} hint={t('settings.channels.mcpDescription')}>
					<Picker
						label={t('settings.cron.form.mcp')}
						groups={servers}
						selected={[...(mcp ?? listed)]}
						onToggle={(ids, on) => save({ mcp: toggled(mcp ?? listed, ids, on) })}
					/>
				</BotRow>
			)}
		</>
	);
}
