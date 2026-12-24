import { useState, type CSSProperties, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { AgentSessionSummary } from '@shared/agent_types';
import type { Bot } from '@shared/bot';
import { TextShimmer } from '@/components/prompt-kit/text-shimmer';
import { BotRow } from './Row';
import { PauseToggle } from './Toggle';
import { running } from './running';

// What a bot is at, with the button that pauses it or lets it go on: the first thing in its sidebar, in both windows.
export function BotPause({ bot, chats, dense }: { readonly bot: Bot; readonly chats: readonly AgentSessionSummary[]; readonly dense?: boolean }): ReactElement {
	const { t } = useTranslation();
	const [error, setError] = useState('');
	const count = running(bot, chats);
	const stopped = chats.filter((chat) => chat.paused).length;
	const { title, hint } = bot.paused
		? {
				title: t('bots.paused', 'Paused'),
				hint: stopped
					? t('bots.pausedChats', { count: stopped, defaultValue: '{{count}} chats go on where they left off when you resume it.' })
					: t('bots.pausedHint', 'It starts nothing by itself. What you write to it still goes ahead.'),
			}
		: chats.some((chat) => chat.needs)
			? { title: <span className="text-amber-500">{t('bots.needsYou', 'Needs you')}</span>, hint: undefined }
			: count
				? {
						title: (
							<TextShimmer duration={2} style={{ '--foreground': 'var(--sidebar-foreground)' } as CSSProperties}>
								{t('bots.working', 'Working')}
							</TextShimmer>
						),
						hint: count > 1 ? t('bots.sessionsRunning', '{{count}} sessions running', { count }) : bot.status?.task,
					}
				: { title: t('bots.ready', 'Ready'), hint: t('bots.readyHint', 'Pausing it stops its work and its background tasks until you resume it.') };
	return (
		<BotRow
			dense={dense}
			title={title}
			hint={
				error ? (
					<span role="alert" className="text-destructive">
						{error}
					</span>
				) : (
					hint && <span className="line-clamp-2">{hint}</span>
				)
			}
		>
			<PauseToggle bot={bot.id} paused={bot.paused} onError={setError} variant={bot.paused ? 'default' : 'outline'} size="icon" className="rounded-full" />
		</BotRow>
	);
}
