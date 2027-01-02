import { useEffect, useState } from 'react';
import { MessageSquare, ScrollText, Square } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { ScriptRun } from '@shared/run_types';
import { formatDuration } from '@/components/prompt-kit/duration';
import { Button } from '@/components/ui/button';
import { ActivityRow } from './ActivityRow';

export function ActivityRun({
	run,
	onOpenChat,
}: {
	readonly run: ScriptRun;
	readonly onOpenChat: (run: ScriptRun) => void;
}): React.JSX.Element {
	const { t } = useTranslation();
	const [shown, setShown] = useState(false);
	const [log, setLog] = useState('');
	const running = run.state === 'running';

	useEffect(() => {
		if (!shown) return;
		const load = (): void => void window.scripts.runLog(run.id).then(setLog).catch(() => undefined);
		load();
		if (!running) return;
		const timer = window.setInterval(load, 2000);
		return () => window.clearInterval(timer);
	}, [shown, running, run.id]);

	const status = run.state === 'done' ? 'idle' : run.state === 'interrupted' ? 'cancelled' : run.state;
	return (
		<ActivityRow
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
						aria-expanded={shown}
						onClick={() => {
							setLog('');
							setShown(!shown);
						}}
					>
						<ScrollText />
					</Button>
					{run.source !== 'child' && (
						<Button type="button" variant="ghost" size="icon-xs" aria-label={t('activity.openChat')} onClick={() => onOpenChat(run)}>
							<MessageSquare />
						</Button>
					)}
					{running && (
						<Button type="button" variant="ghost" size="icon-xs" aria-label={t('activity.stop')} onClick={() => void window.scripts.stopRun(run.id)}>
							<Square className="fill-current" />
						</Button>
					)}
				</>
			}
		>
			<p className="truncate text-xs text-muted-foreground/80" title={run.workdir}>
				{run.workdir}
			</p>
			{shown && (
				<pre className="mt-1 max-h-60 overflow-auto rounded-md bg-muted/50 px-2.5 py-2 font-mono text-xs whitespace-pre-wrap text-muted-foreground">
					{log || t('activity.runs.noOutput')}
				</pre>
			)}
		</ActivityRow>
	);
}
