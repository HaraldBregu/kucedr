import { useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import type { ChannelsState } from '@shared/channel';
import { HistoryPage } from '@/pages/home/History';
import { ChannelDetails } from './Details';
import { ChannelChat } from './Chat';

export function ChannelsPanel({
	list,
	title,
	picked,
}: {
	readonly list: HTMLDivElement | null;
	readonly title: HTMLDivElement | null;
	readonly picked: string;
}): ReactElement | null {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const location = useLocation();
	const [state, setState] = useState<ChannelsState>();
	const [error, setError] = useState('');
	useEffect(() => {
		const load = (): void =>
			void window.app
				.channelsState()
				.then(setState)
				.catch((caught: unknown) => {
					setState((current) => current ?? { channels: [], bots: [] });
					setError(caught instanceof Error ? caught.message : String(caught));
				});
		load();
		return window.app.onChannelsChanged(load);
	}, []);

	const selected = state?.channels.find((channel) => channel.id === picked);
	// Under Settings going home waits until they close, as it would close them; the location here changes only then.
	useEffect(() => {
		if (state && !selected && !window.location.hash.startsWith('#/settings')) navigate('/home', { replace: true });
	}, [state, selected, navigate, location]);
	if (!state || !selected) return null;

	const run = (action: () => Promise<ChannelsState | void>): void => {
		setError('');
		void action()
			.then((next) => next && setState(next))
			.catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught)));
	};
	const name = selected.account ? `${selected.title} ${selected.account}` : selected.title;
	return (
		<HistoryPage
			list={list}
			title={title}
			name={name}
			error={error}
			detail={
				<ChannelDetails
					channel={selected}
					state={state}
					name={name}
					run={run}
				/>
			}
			panel={{ title: t('settings.cron.history.title'), children: <ChannelChat channel={selected.id} /> }}
		/>
	);
}
