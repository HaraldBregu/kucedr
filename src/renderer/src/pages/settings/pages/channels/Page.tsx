import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Radio } from '@kucedr/icons';
import type { ChannelsState } from '@shared/channel';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import {
	SettingsEmptyState,
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsSection,
} from '../../components';
import { ChannelBot } from '@/pages/channels/Bot';
import { ChannelRows } from '@/pages/channels/Rows';
import { BotRow } from '@/pages/home/bots/Row';

export default function ChannelsSettingsPage(): React.JSX.Element {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const [state, setState] = useState<ChannelsState | null>(null);
	const [error, setError] = useState('');
	useEffect(() => {
		const load = (): void => void window.app.channelsState().then(setState);
		load();
		return window.app.onChannelsChanged(load);
	}, []);
	const run = (action: () => Promise<ChannelsState | void>): void => {
		setError('');
		void action()
			.then((next) => next && setState(next))
			.catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught)));
	};

	return (
		<SettingsPageShell>
			<SettingsPageHeader title={t('settings.channels.title')} description={t('settings.channels.description')} />
			<SettingsNotice>{t('settings.channels.notice')}</SettingsNotice>
			{error ? <SettingsNotice variant="destructive">{error}</SettingsNotice> : null}
			{state?.channels.length === 0 ? (
				<SettingsEmptyState
					icon={Radio}
					title={t('settings.channels.empty')}
					description={t('settings.channels.emptyDescription')}
				>
					<Button size="sm" onClick={() => navigate('/settings/plugins')}>
						{t('settings.channels.browse')}
					</Button>
				</SettingsEmptyState>
			) : null}
			{state?.channels.map((channel) => {
				const ready = channel.settings.every((setting) => setting.set || !setting.required);
				const name = channel.account ? `${channel.title} ${channel.account}` : channel.title;
				return (
					<SettingsSection
						key={channel.id}
						title={name}
						description={channel.description}
						action={
							<Switch
								checked={channel.enabled}
								disabled={!ready && !channel.enabled}
								aria-label={t('settings.channels.enable', { name })}
								onCheckedChange={(checked) => run(() => window.app.channelsEnable(channel.id, checked))}
							/>
						}
					>
						<SettingsPanel>
							<ChannelRows channel={channel} run={run} />
							{channel.id !== channel.plugin ? <ChannelBot channel={channel} state={state} run={run} /> : null}
							{state.channels.findLast((item) => item.plugin === channel.plugin) === channel && (
								<BotRow title={t('settings.channels.another', { name: channel.title })} hint={t('settings.channels.anotherDescription', { name: channel.title })}>
									<Button variant="outline" size="sm" onClick={() => run(() => window.app.channelsAdd(channel.plugin))}>
										{t('settings.channels.add')}
									</Button>
								</BotRow>
							)}
						</SettingsPanel>
					</SettingsSection>
				);
			})}
		</SettingsPageShell>
	);
}
