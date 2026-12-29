import { useEffect, useState, type ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ChannelsState } from '@shared/channel';
import { HistoryPage } from '@/pages/home/History';
import { ChannelDetails } from './Details';
import { ChannelChat } from './Chat';

export function ChannelsPanel({
	list,
	title,
	closed,
	onClose,
	picked,
}: {
	readonly list: HTMLDivElement | null;
	readonly title: HTMLDivElement | null;
	// The session history container is closed; onClose closes it.
	readonly closed: boolean;
	readonly onClose: () => void;
	readonly picked: string;
}): ReactElement | null {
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
	const name = selected.account ? `${selected.title} ${selected.account}` : selected.title;
	return (
		<HistoryPage
			list={list}
			title={title}
			closed={closed}
			onClose={onClose}
			name={name}
			error={error}
			detail={
				<ChannelDetails
					channel={selected}
					name={name}
					run={run}
				/>
			}
		>
			<ChannelChat channel={selected.id} />
		</HistoryPage>
	);
}
