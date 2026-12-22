import type { ReactElement } from 'react';
import { Bell } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import type { Live } from './live';

// How a terminal is: how far what runs in it is, what happened in it since it last had the focus, or that something runs.
export function Status({ live }: { readonly live: Live }): ReactElement | null {
	const { t } = useTranslation();
	const { mark, progress, busy, track } = live;
	if (progress !== undefined) return <span className="shrink-0 text-[11px] tabular-nums">{progress}%</span>;
	if (mark === 'bell') return <Bell role="img" aria-label={t('terminal.bell', 'It called for you')} className="size-3 shrink-0 text-amber-500" />;
	if (mark)
		return (
			<span
				role="img"
				aria-label={mark === 'failed' ? t('terminal.commandFailed', 'A command failed') : t('terminal.commandDone', 'A command finished')}
				className={cn('mx-[3px] size-1.5 shrink-0 rounded-full', mark === 'failed' ? 'bg-destructive' : 'bg-emerald-600 dark:bg-emerald-400')}
			/>
		);
	if (busy || track.current?.output) return <span role="img" aria-label={t('terminal.running', 'Running')} className="mx-[3px] size-1.5 shrink-0 animate-pulse rounded-full bg-current" />;
	return null;
}
