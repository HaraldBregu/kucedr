import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ScriptRun } from '@shared/run_types';
import { formatDuration } from '@/components/prompt-kit/duration';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ActivityStatus } from './ActivityStatus';

export function ActivityRuns({
	runs,
	onOpenChat,
}: {
	readonly runs: readonly ScriptRun[];
	readonly onOpenChat: (run: ScriptRun) => void;
}): React.JSX.Element {
	const { t } = useTranslation();
	const [shown, setShown] = useState<string>();
	const [log, setLog] = useState('');
	const running = runs.some((run) => run.id === shown && run.state === 'running');

	useEffect(() => {
		if (!shown) return;
		const load = (): void => void window.scripts.runLog(shown).then(setLog).catch(() => undefined);
		load();
		if (!running) return;
		const timer = window.setInterval(load, 2000);
		return () => window.clearInterval(timer);
	}, [shown, running]);

	if (runs.length === 0) return <p className="px-2 py-3 text-sm text-muted-foreground">{t('activity.runs.empty')}</p>;
	return (
		<div className="flex flex-col gap-2">
			{runs.map((run) => {
				const status = run.state === 'done' ? 'idle' : run.state === 'interrupted' ? 'cancelled' : run.state;
				return (
					<div key={run.id} className="flex min-w-0 gap-3 rounded-lg border bg-card px-3 py-3 text-sm">
						<div className="pt-0.5">
							<ActivityStatus status={status} />
						</div>
						<div className="flex min-w-0 flex-1 flex-col gap-1.5">
							<p className="line-clamp-2 font-mono text-xs break-all">{run.command}</p>
							<div className="flex flex-wrap items-center gap-1.5 text-xs">
								<Badge variant={run.state === 'failed' ? 'destructive' : 'outline'}>
									{t(`activity.status.${status}`)}
								</Badge>
								<span className="text-muted-foreground">
									{run.exitCode !== undefined ? t('activity.runs.exit', { code: run.exitCode }) : run.signal}
								</span>
							</div>
							<p className="truncate text-xs text-muted-foreground" title={run.workdir}>
								{run.workdir}
							</p>
							<p className="text-xs text-muted-foreground">
								{[
									t('activity.started', { time: new Date(run.startedAt).toLocaleString() }),
									run.endedAt
										? t('activity.runs.took', {
												duration: formatDuration(Date.parse(run.endedAt) - Date.parse(run.startedAt)),
											})
										: '',
								]
									.filter(Boolean)
									.join(' · ')}
							</p>
							{shown === run.id && (
								<pre className="max-h-60 overflow-auto rounded-md bg-muted/50 px-2.5 py-2 font-mono text-xs whitespace-pre-wrap text-muted-foreground">
									{log || t('activity.runs.noOutput')}
								</pre>
							)}
							<div className="mt-1 flex gap-2">
								<Button
									type="button"
									variant="outline"
									size="sm"
									aria-expanded={shown === run.id}
									onClick={() => {
										setLog('');
										setShown(shown === run.id ? undefined : run.id);
									}}
								>
									{t('activity.runs.log')}
								</Button>
								{run.source !== 'child' && (
									<Button type="button" variant="outline" size="sm" onClick={() => onOpenChat(run)}>
										{t('activity.openChat')}
									</Button>
								)}
								{run.state === 'running' && (
									<Button type="button" variant="outline" size="sm" onClick={() => void window.scripts.stopRun(run.id)}>
										{t('activity.stop')}
									</Button>
								)}
							</div>
						</div>
					</div>
				);
			})}
		</div>
	);
}
