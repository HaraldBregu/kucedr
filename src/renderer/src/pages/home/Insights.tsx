import { useEffect, useState, type ReactElement } from 'react';
import { ChartNoAxesColumn, Cpu, Wrench } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { AgentRunInsights } from '@shared/agent_types';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { formatDuration } from '@/components/prompt-kit/duration';
import type { AgentMessage } from './context';

export function Insights({ sessionId, reply, message }: {
	readonly sessionId: string;
	readonly reply: string | number;
	readonly message: Pick<AgentMessage, 'model' | 'startedAtMs' | 'completedAtMs' | 'inputTokens' | 'outputTokens'>;
}): ReactElement {
	const { t, i18n } = useTranslation();
	const [open, setOpen] = useState(false);
	const [data, setData] = useState<AgentRunInsights | null>();
	const [failed, setFailed] = useState(false);

	useEffect(() => {
		if (!open) return;
		let current = true;
		setData(undefined);
		setFailed(false);
		window.agent.getRunInsights(sessionId, reply).then(
			(result) => { if (current) setData(result); },
			() => { if (current) setFailed(true); }
		);
		return () => { current = false; };
	}, [open, sessionId, reply]);

	const title = t('chat.insights.title');
	const locale = i18n?.language;
	const total = message.startedAtMs === undefined || message.completedAtMs === undefined
		? undefined : Math.max(0, message.completedAtMs - message.startedAtMs);
	const metrics = ([
		['model', message.model],
		['firstToken', data?.firstTokenMs === undefined ? undefined : formatDuration(data.firstTokenMs)],
		['total', total === undefined ? undefined : formatDuration(total)],
		['turns', data?.turns?.toLocaleString(locale)],
		['input', (data?.inputTokens ?? (message.inputTokens || undefined))?.toLocaleString(locale)],
		['output', (data?.outputTokens ?? (message.outputTokens || undefined))?.toLocaleString(locale)],
		['cached', data?.cachedTokens?.toLocaleString(locale)],
		...(data ? [
			['cost', data.costUsd === undefined
				? t(`chat.insights.${data.costPrecision === 'local' ? 'local' : 'unknown'}`)
				: data.costUsd.toLocaleString(locale, {
					style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 6,
				})],
			...(data.costUsd === undefined || !data.costPrecision ? [] : [
				['precision', t(`chat.insights.sources.${data.costPrecision}`, { date: data.costPriceDate })],
			]),
		] : []),
	] as [string, string | undefined][]).filter(([, value]) => value !== undefined);
	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<Button type="button" variant="ghost" size="icon-xs"
					className="text-muted-foreground hover:text-foreground" aria-label={title} title={title}>
					<ChartNoAxesColumn className="size-3.5" />
				</Button>
			</PopoverTrigger>
			<PopoverContent align="start" aria-label={title} className="grid max-h-[min(70vh,28rem)] w-80 gap-3 overflow-y-auto p-3 text-sm">
				<h3 className="font-medium">{title}</h3>
				{metrics.length > 0 && <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5">
					{metrics.map(([key, value]) => (
						<div className="contents" key={key}>
							<dt className="text-muted-foreground">{t(`chat.insights.${key}`)}</dt>
							<dd className="text-right tabular-nums [overflow-wrap:anywhere]">{value}</dd>
						</div>
					))}
				</dl>}
				{data && data.steps.length > 0 && <section className="border-t pt-3">
					<h3 className="mb-2 font-medium">{t('chat.insights.timeline')}</h3>
					<ol className="grid gap-2">
						{data.steps.map((step, index) => (
							<li key={index} className="flex items-baseline gap-2">
								{step.kind === 'model' ? <Cpu aria-hidden className="size-3.5 shrink-0 self-center" />
									: <Wrench aria-hidden className="size-3.5 shrink-0 self-center" />}
								<span className="min-w-0 flex-1 break-words">
									<span className="text-muted-foreground">{t(`chat.insights.${step.purpose ?? step.kind}`)}</span>{step.name}
								</span>
								<span className="text-right text-xs text-muted-foreground tabular-nums">
									{step.offsetMs !== undefined && <span className="block">+{formatDuration(step.offsetMs)}</span>}
									{step.durationMs !== undefined && t('chat.insights.duration', { time: formatDuration(step.durationMs) })}
								</span>
							</li>
						))}
					</ol>
				</section>}
				{(failed || (data === null && metrics.length === 0)) && <p role="status" className="text-muted-foreground">
					{t(failed ? 'chat.insights.error' : 'chat.insights.empty')}
				</p>}
			</PopoverContent>
		</Popover>
	);
}
