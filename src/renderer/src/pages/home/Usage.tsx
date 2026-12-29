import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { Coins, Database, Gauge } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import type { HomeChatMessage } from './context/state';
import { contextTokens } from './tokens';
import { chatMetrics } from './metrics';

export function Usage({
	sessionId,
	providerId,
	modelId,
	contextWindow,
	messages,
	draft,
	hasAttachments,
}: {
	sessionId: string;
	providerId: string;
	modelId: string;
	contextWindow?: number;
	messages: readonly HomeChatMessage[];
	draft: string;
	hasAttachments: boolean;
}): ReactElement {
	const { t, i18n } = useTranslation();
	const usage = contextTokens(messages, providerId, modelId, draft);
	const { turns, steps, speed, tokens, last, session } = useMemo(() => chatMetrics(messages), [messages]);
	const locale = i18n?.language;
	const [credits, setCredits] = useState(0);
	useEffect(() => {
		let active = true;
		void window.agent.getCredits(sessionId).then(
			(value) => active && setCredits(value),
			() => active && setCredits(0)
		);
		return () => {
			active = false;
		};
	}, [sessionId, tokens]);
	const limit = contextWindow ?? usage.contextWindow;
	const percent = limit ? Math.min(100, Math.round((usage.tokens / limit) * 100)) : undefined;
	const estimated = usage.estimated || hasAttachments;
	const label = limit
		? t(estimated ? 'chat.usage.estimated' : 'chat.usage.context', {
				used: usage.tokens.toLocaleString(),
				limit: limit.toLocaleString(),
				percent,
				defaultValue: `${estimated ? 'Estimated context' : 'Context'}: {{used}} / {{limit}} tokens ({{percent}}% used)`,
			})
		: t('chat.usage.unavailable', 'Context window unavailable');
	return (
		<div className="-mb-2 flex min-h-4 flex-wrap items-center justify-end gap-x-2 gap-y-0.5 px-1 pt-2 sm:gap-x-5 text-[10px] leading-4 tabular-nums text-muted-foreground">
			{turns > 0 && (
				<span className="inline-flex items-center gap-1 whitespace-nowrap">
					<Gauge aria-hidden className="size-3" />
					{t('chat.usage.turns', { count: turns, defaultValue: '{{count}} turns' })}
					{' '}{t('toolActivity.steps', { count: steps, defaultValue: '{{count}} steps' })}
					{speed !== undefined && <span>· {speed.toLocaleString(locale, { maximumFractionDigits: speed < 1 ? 1 : 0 })} tok/s</span>}
				</span>
			)}
			{tokens > 0 && (
				<span className="inline-flex items-center gap-1 whitespace-nowrap">
					<Database aria-hidden className="size-3" />
					{tokens.toLocaleString(locale, { notation: 'compact', maximumFractionDigits: 1 })} tok
					{session !== undefined && <span>· {t('chat.usage.hit', 'Cache hit')} {session}%</span>}
				</span>
			)}
			{credits > 0 && (
				<span className="inline-flex items-center gap-1 whitespace-nowrap">
					<Coins aria-hidden className="size-3" />
					{t('chat.usage.credits', { count: credits, amount: credits.toLocaleString(locale) })}
				</span>
			)}
			<Tooltip>
				<TooltipTrigger
					render={<button type="button" aria-label={label} />}
					className={cn(
						'h-4 rounded-full px-1 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring',
						percent !== undefined && percent >= 95 && 'text-destructive'
					)}
				>
					{t('chat.usage.label', 'Context')} {percent === undefined ? '—' : `${percent}%`}
				</TooltipTrigger>
				<TooltipContent className="flex-col items-start gap-1">
					<span>{label}</span>
					{last !== undefined ? (
						<span>
							{t('chat.usage.cached', {
								last,
								session,
								defaultValue: 'Cached {{last}}% of input last turn, {{session}}% this chat',
							})}
						</span>
					) : null}
					{!usage.measured ? (
						<span>
							{t('chat.usage.estimateNote', 'Estimate of conversation and draft; instructions and tools are included when a request starts.')}
						</span>
					) : null}
					{hasAttachments ? (
						<span>{t('chat.usage.attachmentsNote', 'Attachment tokens are counted after the provider processes them.')}</span>
					) : null}
					{!limit ? <span>{t('chat.usage.noLimit', 'The provider has not reported a context limit for this model.')}</span> : null}
				</TooltipContent>
			</Tooltip>
		</div>
	);
}
