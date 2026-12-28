import { useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { ChannelsState } from '@shared/channel';
import type { useWidth } from '@/hooks/width';
import { HistoryPage } from '@/pages/home/History';
import { TaskSession } from '@/pages/tasks/Session';
import { ChannelDetails } from './Details';
import { ChannelSessions } from './Sessions';

export function ChannelsPanel({
	list,
	title,
	actions,
	picked,
	session,
	width,
}: {
	readonly list: HTMLDivElement | null;
	readonly title: HTMLDivElement | null;
	readonly actions: HTMLDivElement | null;
	readonly picked: string;
	readonly session: string | undefined;
	readonly width: ReturnType<typeof useWidth>;
}): ReactElement | null {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const [state, setState] = useState<ChannelsState>();
	const [error, setError] = useState('');
	useEffect(() => {
		const load = (): void =>
			void window.app
				.channelsState()
				.then(setState)
				.catch((caught: unknown) => {
					setState((current) => current ?? { channels: [] });
					setError(caught instanceof Error ? caught.message : String(caught));
				});
		load();
		return window.app.onChannelsChanged(load);
	}, []);

	const selected = state?.channels.find((channel) => channel.id === picked);
	useEffect(() => {
		if (state && !selected) navigate('/home', { replace: true });
	}, [state, selected, navigate]);
	if (!state || !selected) return null;

	const run = (action: () => Promise<ChannelsState | void>): void => {
		setError('');
		void action()
			.then((next) => next && setState(next))
			.catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught)));
	};
	const path = `/channels/${encodeURIComponent(selected.id)}`;
	const name = selected.account ? `${selected.title} ${selected.account}` : selected.title;
	return (
		<HistoryPage
			list={list}
			title={title}
			actions={actions}
			width={width}
			root={t('settings.channels.title')}
			name={name}
			error={error}
			onBack={session ? () => navigate(path) : undefined}
			detail={
				<ChannelDetails
					channel={selected}
					name={name}
					last={state.channels.findLast((item) => item.plugin === selected.plugin) === selected}
					run={run}
				/>
			}
		>
			{session ? <TaskSession key={session} sessionId={session} /> : <ChannelSessions channel={selected.id} onOpen={(id) => navigate(`${path}/${id}`)} />}
		</HistoryPage>
	);
}
