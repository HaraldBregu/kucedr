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
	const longest = Math.max(1, ...durations);
	return (
		<Collapsible defaultOpen className="flex shrink-0 flex-col">
			<CollapsibleTrigger render={<Button variant="ghost" className="group h-12 w-full shrink-0 justify-between rounded-none px-4 text-sm font-normal text-muted-foreground hover:bg-transparent aria-expanded:bg-transparent" />}>
				{t('chat.performance.title')}
				<ChevronDown className="size-4 transition-transform group-data-open:rotate-180" aria-hidden />
			</CollapsibleTrigger>
			<CollapsibleContent>
				<div className="flex h-16 items-end gap-0.5 px-4 pb-3" role="list">
					{replies.map((reply, index) => {
						const label = t('chat.performance.reply', { index: index + 1, time: formatDuration(durations[index]) });
						return (
							<Tooltip key={reply.id}>
								<TooltipTrigger render={<div role="listitem" aria-label={label} className="min-h-0.5 max-w-3 flex-1 rounded-sm bg-primary/60 hover:bg-primary" style={{ height: `${(durations[index] / longest) * 100}%` }} />} />
								<TooltipContent side="left">
									{label}
									{reply.outputTokens ? <span className="block">{t('chat.performance.tokens', { count: reply.outputTokens })}</span> : null}
								</TooltipContent>
							</Tooltip>
						);
					})}
				</div>
			</CollapsibleContent>
		</Collapsible>
	);
}
