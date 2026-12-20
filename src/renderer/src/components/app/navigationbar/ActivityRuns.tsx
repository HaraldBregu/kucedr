import { useEffect, useState } from 'react';
import { MessageSquare, ScrollText, Square } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ScriptRun } from '@shared/run_types';
import { formatDuration } from '@/components/prompt-kit/duration';
import { Button } from '@/components/ui/button';
import { ActivityRow } from './ActivityRow';
import { ActivitySection } from './ActivitySection';

export function ActivityRuns({
	runs,
	onOpenChat,
}: {
	readonly runs: readonly ScriptRun[];
	readonly onOpenChat: (run: ScriptRun) => void;
}): React.JSX.Element | null {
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

	if (runs.length === 0) return null;
	return (
		<ActivitySection title={t('activity.sections.runs')}>
			{runs.map((run) => {
				const status = run.state === 'done' ? 'idle' : run.state === 'interrupted' ? 'cancelled' : run.state;
				return (
					<ActivityRow
						key={run.id}
						status={status}
						title={run.command}
						mono
						time={run.startedAt}
						meta={[
							run.exitCode !== undefined ? t('activity.runs.exit', { code: run.exitCode }) : run.signal,
							run.endedAt
								? t('activity.runs.took', {
										duration: formatDuration(Date.parse(run.endedAt) - Date.parse(run.startedAt)),
									})
								: '',
						]
							.filter(Boolean)
							.join(' · ')}
						actions={
							<>
								<Button
									type="button"
									variant="ghost"
									size="icon-xs"
									aria-label={t('activity.runs.log')}
									aria-expanded={shown === run.id}
									onClick={() => {
										setLog('');
										setShown(shown === run.id ? undefined : run.id);
									}}
								>
									<ScrollText />
								</Button>
								{run.source !== 'child' && (
									<Button type="button" variant="ghost" size="icon-xs" aria-label={t('activity.openChat')} onClick={() => onOpenChat(run)}>
										<MessageSquare />
									</Button>
								)}
								{run.state === 'running' && (
									<Button type="button" variant="ghost" size="icon-xs" aria-label={t('activity.stop')} onClick={() => void window.scripts.stopRun(run.id)}>
										<Square />
									</Button>
								)}
							</>
						}
					>
						<p className="truncate text-xs text-muted-foreground/80" title={run.workdir}>
							{run.workdir}
						</p>
						{shown === run.id && (
							<pre className="mt-1 max-h-60 overflow-auto rounded-md bg-muted/50 px-2.5 py-2 font-mono text-xs whitespace-pre-wrap text-muted-foreground">
								{log || t('activity.runs.noOutput')}
							</pre>
						)}
					</ActivityRow>
				);
			})}
		</ActivitySection>
	);
}
