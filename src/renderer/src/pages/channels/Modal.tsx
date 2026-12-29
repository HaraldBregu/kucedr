import { useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Radio } from '@kucedr/icons';
import type { ChannelsState } from '@shared/channel';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { SettingsEmptyState, SettingsNotice } from '@/pages/settings/components';
import { ChannelChat } from './Chat';
import { ChannelDetails } from './Details';

// The channels in a window like Settings: the list on the left, the picked one's settings, then its chats.
export function ChannelsModal({ open, onOpenChange }: { readonly open: boolean; readonly onOpenChange: (open: boolean) => void }): ReactElement {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const [state, setState] = useState<ChannelsState>();
	const [picked, setPicked] = useState<string>();
	const [error, setError] = useState('');
	useEffect(() => {
		if (!open) return;
		const load = (): void => void window.app.channelsState().then(setState).catch(() => undefined);
		load();
		return window.app.onChannelsChanged(load);
	}, [open]);

	const run = (action: () => Promise<ChannelsState | void>): void => {
		setError('');
		void action()
			.then((next) => next && setState(next))
			.catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught)));
	};
	const name = (channel: ChannelsState['channels'][number]): string => (channel.account ? `${channel.title} ${channel.account}` : channel.title);
	const selected = state?.channels.find((channel) => channel.id === picked) ?? state?.channels[0];

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="flex h-[calc(100%-2rem)] w-[calc(100%-2rem)] max-w-6xl gap-0 overflow-hidden p-0 sm:h-[calc(100%-6rem)] sm:w-[calc(100%-6rem)] sm:max-w-6xl">
				<DialogTitle className="sr-only">{t('settings.channels.title')}</DialogTitle>
				<aside className="flex w-64 shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-sidebar-border/60 bg-sidebar p-2 pt-3 text-sidebar-foreground">
					<p className="px-2.5 pb-1.5 text-xs font-medium text-muted-foreground">{t('settings.channels.title')}</p>
					{state?.channels.map((channel) => (
						<button
							key={channel.id}
							type="button"
							className={cn(
								'flex min-w-0 flex-col rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-sidebar-accent',
								channel.id === selected?.id && 'bg-sidebar-accent text-sidebar-accent-foreground'
							)}
							onClick={() => setPicked(channel.id)}
						>
							<span className="truncate">{channel.title}</span>
							{channel.bot?.name || channel.account ? <span className="truncate text-xs text-muted-foreground">{channel.bot?.name ?? channel.account}</span> : null}
						</button>
					))}
				</aside>
				{state && !selected ? (
					<div className="flex min-w-0 flex-1 items-center justify-center bg-background">
						<SettingsEmptyState icon={Radio} title={t('settings.channels.empty')} description={t('settings.channels.emptyDescription')}>
							<Button
								size="sm"
								onClick={() => {
									onOpenChange(false);
									navigate('/settings/plugins');
								}}
							>
								{t('settings.channels.browse')}
							</Button>
						</SettingsEmptyState>
					</div>
				) : selected && state ? (
					<div className="flex min-w-0 flex-1 bg-background">
						<div className="flex w-1/2 min-w-0 flex-col border-r border-sidebar-border/60">
							<header className="flex h-12 shrink-0 items-center border-b border-sidebar-border/60 px-4 text-sm font-medium">{t('settings.title')}</header>
							<div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-6">
								{error ? <SettingsNotice variant="destructive">{error}</SettingsNotice> : null}
								<ChannelDetails key={selected.id} channel={selected} state={state} name={name(selected)} run={run} />
							</div>
						</div>
						<div className="flex w-1/2 min-w-0 flex-col">
							<header className="flex h-12 shrink-0 items-center border-b border-sidebar-border/60 px-4 pr-12 text-sm font-medium">
								{t('settings.cron.history.title')}
							</header>
							<div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
								<ChannelChat channel={selected.id} />
							</div>
						</div>
					</div>
				) : null}
			</DialogContent>
		</Dialog>
	);
}
