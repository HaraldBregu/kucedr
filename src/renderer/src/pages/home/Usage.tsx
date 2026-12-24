import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import type { HomeChatMessage } from './context/state';
import { contextTokens } from './tokens';
import { cachedPercent } from './cached';

export function Usage({
	providerId,
	modelId,
	contextWindow,
	messages,
	draft,
	hasAttachments,
	className,
	ringOnly = false,
}: {
	providerId: string;
	modelId: string;
	contextWindow?: number;
	messages: readonly HomeChatMessage[];
	draft: string;
	hasAttachments: boolean;
	className?: string;
	ringOnly?: boolean;
}): ReactElement {
	const { t } = useTranslation();
	const usage = contextTokens(messages, providerId, modelId, draft);
	const cached = cachedPercent(messages);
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
		<Tooltip>
			<TooltipTrigger
				render={<button type="button" aria-label={label} />}
				className={cn('flex h-9 shrink-0 items-center gap-1.5 rounded-full px-2 text-xs text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring', className)}
			>
				<svg
					viewBox="0 0 24 24"
					className={cn(
						'size-5 -rotate-90',
						percent !== undefined && percent >= 95
							? 'text-destructive'
							: percent !== undefined && percent >= 80
								? 'text-muted-foreground'
								: 'text-muted-foreground'
					)}
					role="progressbar"
					aria-label={t('chat.usage.used', 'Context window used')}
					aria-valuemin={0}
					aria-valuemax={100}
					aria-valuenow={percent}
					aria-valuetext={label}
				>
					<circle
						cx="12"
						cy="12"
						r="9"
						fill="none"
						stroke="currentColor"
						strokeWidth="2.5"
						className="opacity-20"
					/>
					<circle
						cx="12"
						cy="12"
						r="9"
						fill="none"
						stroke="currentColor"
						strokeWidth="2.5"
						pathLength="100"
						strokeDasharray={`${limit ? Math.min(100, (usage.tokens / limit) * 100) : 0} 100`}
						strokeLinecap="round"
					/>
				</svg>
				{ringOnly ? null : <span>{percent === undefined ? '—' : `${percent}%`}</span>}
			</TooltipTrigger>
			<TooltipContent className="flex-col items-start gap-1">
				<span>{label}</span>
				{cached.last !== undefined ? (
					<span>
						{t('chat.usage.cached', {
							last: cached.last,
							session: cached.session,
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
	);
}
