import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { formatDuration } from '@/components/prompt-kit/duration';
import type { AgentMessage } from '../context';

export function Performance({ replies }: { readonly replies: readonly AgentMessage[] }): React.JSX.Element {
	const { t } = useTranslation();
	const durations = replies.map((reply) => Math.max(0, (reply.completedAtMs ?? 0) - (reply.startedAtMs ?? 0)));
	const speeds = replies.map((reply, index) => (reply.outputTokens && durations[index] ? reply.outputTokens / (durations[index] / 1000) : 0));
	const fastest = Math.max(1, ...speeds);
	const timed = durations.filter(Boolean);
	const average = timed.length ? timed.reduce((sum, value) => sum + value, 0) / timed.length : 0;
	const measured = speeds.filter(Boolean);
	const speed = measured.length ? measured.reduce((sum, value) => sum + value, 0) / measured.length : 0;
	return (
		<Collapsible defaultOpen className="flex shrink-0 flex-col">
			<CollapsibleTrigger render={<Button variant="ghost" className="group h-12 w-full shrink-0 justify-between rounded-none px-4 text-sm font-normal text-muted-foreground hover:bg-transparent aria-expanded:bg-transparent" />}>
				{t('chat.performance.title')}
				<ChevronDown className="size-4 transition-transform group-data-open:rotate-180" aria-hidden />
			</CollapsibleTrigger>
			<CollapsibleContent>
				<dl className="grid grid-cols-2 gap-2 px-4 pb-3">
					<div>
						<dt className="text-xs text-muted-foreground">{t('chat.performance.speed')}</dt>
						<dd className="text-lg font-semibold tabular-nums">{speed ? t('chat.performance.rate', { rate: Math.round(speed) }) : '—'}</dd>
					</div>
					<div>
						<dt className="text-xs text-muted-foreground">{t('chat.performance.time')}</dt>
						<dd className="text-lg font-semibold tabular-nums">{average ? formatDuration(Math.round(average)) : '—'}</dd>
					</div>
				</dl>
				<div className="flex h-16 items-end gap-0.5 px-4 pb-3" role="list" aria-label={t('chat.performance.perReply')}>
					{replies.map((reply, index) => {
						const label = t('chat.performance.reply', { index: index + 1, time: formatDuration(durations[index]) });
						return (
							<Tooltip key={reply.id}>
								<TooltipTrigger render={<div role="listitem" aria-label={label} className="min-h-0.5 max-w-3 flex-1 rounded-sm bg-primary/60 hover:bg-primary" style={{ height: `${(speeds[index] / fastest) * 100}%` }} />} />
								<TooltipContent side="left">
									{label}
									{reply.model ? <span className="block">{reply.model}</span> : null}
									{speeds[index] ? <span className="block">{t('chat.performance.rate', { rate: Math.round(speeds[index]) })}</span> : null}
									{reply.outputTokens ? <span className="block">{t('chat.performance.tokens', { count: reply.outputTokens })}</span> : null}
								</TooltipContent>
							</Tooltip>
						);
					})}
				</div>
				<p className="px-4 pb-3 text-xs text-muted-foreground">{t('chat.performance.perReply')}</p>
			</CollapsibleContent>
		</Collapsible>
	);
}
