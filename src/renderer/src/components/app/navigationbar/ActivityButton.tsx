import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { CodingActivitySession } from '@shared/coding_types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useChatSession } from '@/contexts/chat-session';
import { useActivity } from '@/hooks/activity';
import { useBoard } from '@/hooks/board';
import { useRuns } from '@/hooks/runs';
import { cn } from '@/lib/utils';
import { useSpaces } from '@/spaces/context';
import { scoped } from '@/spaces/scoped';
import { ActivityRuns } from './ActivityRuns';
import { ActivityStatus } from './ActivityStatus';
import { ActivityTasks } from './ActivityTasks';

// Background work: ringed while a coding agent, a script or a task runs, and holds requests, sessions, script runs and tasks.
export function ActivityButton(): React.JSX.Element {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { setSessionId } = useChatSession();
	const { current, workspaces, select } = useSpaces();
	const { sessions, approvals } = useActivity();
	const runs = useRuns();
	const board = useBoard();
	const [open, setOpen] = useState(false);
	const title = t('activity.title');
	const live = (session: CodingActivitySession): boolean =>
		session.status === 'running' || session.status === 'waiting';
	const working = board.filter((entry) => entry.state === 'running');
	const running = {
		agents: sessions.filter(live).length,
		scripts: working.filter((entry) => entry.kind === 'script').length,
		tasks: working.filter((entry) => entry.kind === 'task' && entry.workspaceId === current).length,
	};

	useEffect(() => {
		const show = (): void => setOpen(true);
		window.addEventListener('kucedr:open-activity', show);
		return () => window.removeEventListener('kucedr:open-activity', show);
	}, []);

	const openChat = async (
		session: Pick<CodingActivitySession, 'workspaceId' | 'chatId'>
	): Promise<void> => {
		setOpen(false);
		if (session.workspaceId !== current) {
			const name =
				workspaces.find((item) => item.id === session.workspaceId)?.name ?? session.workspaceId;
			if (
				!(await window.win.confirmSwitch(
					t('activity.switchTitle', { name }),
					t('activity.switchDetail')
				))
			)
				return;
			localStorage.setItem(scoped('chat-session-id', session.workspaceId), session.chatId);
			navigate('/home');
			void select(session.workspaceId);
			return;
		}
		setSessionId(session.chatId);
		navigate('/home');
		window.dispatchEvent(new Event('kucedr:show-chat'));
	};

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<Tooltip>
				<TooltipTrigger
					render={
						<PopoverTrigger asChild>
							<Button
								type="button"
								variant="ghost"
								size="icon"
								className="relative size-8 rounded-full"
								aria-label={title}
							>
								<Bell strokeWidth={1.8} />
								{(running.agents > 0 || working.length > 0) && (
									<span
										aria-hidden="true"
										className="pointer-events-none absolute inset-1 animate-spin rounded-full border-[1.5px] border-foreground/15 border-t-foreground/70"
									/>
								)}
								{approvals.length > 0 && (
									<span
										aria-hidden="true"
										className="absolute right-1 top-1 size-2 rounded-full bg-amber-500"
									/>
								)}
							</Button>
						</PopoverTrigger>
					}
				/>
				<TooltipContent side="bottom">{title}</TooltipContent>
			</Tooltip>
			<PopoverContent
				align="end"
				className="flex max-h-[75vh] w-[26rem] flex-col gap-2 overflow-y-auto p-3"
			>
				{approvals.length > 0 && (
					<section className="flex flex-col gap-1 border-b pb-2">
						<p className="px-2 py-1 text-xs font-medium text-muted-foreground">
							{t('activity.needsYou')}
						</p>
						{approvals.map((approval) => (
							<div
								key={approval.requestId}
								className="flex flex-col gap-2 rounded-md bg-muted/50 px-2 py-2"
							>
								<div className="min-w-0 text-sm">
									<p className="break-words">{approval.summary}</p>
									<p className="truncate text-xs text-muted-foreground">
										{[approval.harness, approval.toolName, approval.folder]
											.filter(Boolean)
											.join(' · ')}
									</p>
								</div>
								<div className="flex justify-end gap-2">
									<Button
										type="button"
										variant="outline"
										size="sm"
										onClick={() => void window.coder.respondActivity(approval.requestId, false)}
									>
										{t('activity.deny')}
									</Button>
									<Button
										type="button"
										size="sm"
										onClick={() => void window.coder.respondActivity(approval.requestId, true)}
									>
										{t('activity.allow')}
									</Button>
								</div>
							</div>
						))}
					</section>
				)}
				<section className="flex flex-col gap-2">
					<h3 className="flex items-center gap-2 px-2 text-xs font-medium text-muted-foreground">
						{t('activity.tabs.agents')}
						{running.agents > 0 && <Badge variant="outline">{running.agents}</Badge>}
					</h3>
					{sessions.length === 0 ? (
						<p className="px-2 py-3 text-sm text-muted-foreground">{t('activity.empty')}</p>
					) : (
						sessions.map((session) => (
							<div
								key={session.id}
								className="flex min-w-0 gap-3 rounded-lg border bg-card px-3 py-3 text-sm"
							>
								<div className="pt-0.5">
									<ActivityStatus status={session.status} />
								</div>
								<div className="flex min-w-0 flex-1 flex-col gap-1.5">
									<p className="line-clamp-2 font-medium break-words">{session.task}</p>
									<div className="flex flex-wrap items-center gap-1.5 text-xs">
										<Badge variant={session.status === 'failed' ? 'destructive' : 'outline'}>
											{t(`activity.status.${session.status}`)}
										</Badge>
										{session.harness && (
											<span className="text-muted-foreground">{session.harness}</span>
										)}
									</div>
									<p className="truncate text-xs text-muted-foreground" title={session.folder}>
										{session.folder}
									</p>
									<p className="text-xs text-muted-foreground">
										{[
											t('activity.started', { time: new Date(session.startedAt).toLocaleString() }),
											session.changedFiles.length
												? t('activity.changedFiles', { count: session.changedFiles.length })
												: '',
										]
											.filter(Boolean)
											.join(' · ')}
									</p>
									{(session.error ?? session.lastEvent) && (
										<p
											className={cn(
												'line-clamp-2 text-xs break-words',
												session.error ? 'text-destructive' : 'text-muted-foreground'
											)}
										>
											{session.error ?? session.lastEvent}
										</p>
									)}
									<div className="mt-1 flex gap-2">
										{session.chatId && (
											<Button
												type="button"
												variant="outline"
												size="sm"
												onClick={() => void openChat(session)}
											>
												{t('activity.openChat')}
											</Button>
										)}
										{live(session) && (
											<Button
												type="button"
												variant="outline"
												size="sm"
												onClick={() => void window.coder.stopActivity(session.id)}
											>
												{t('activity.stop')}
											</Button>
										)}
									</div>
								</div>
							</div>
						))
					)}
				</section>
				<section className="flex flex-col gap-2 border-t pt-2">
					<h3 className="flex items-center gap-2 px-2 text-xs font-medium text-muted-foreground">
						{t('activity.tabs.scripts')}
						{running.scripts > 0 && <Badge variant="outline">{running.scripts}</Badge>}
					</h3>
					<ActivityRuns runs={runs} onOpenChat={(run) => void openChat(run)} />
				</section>
				<section className="flex flex-col gap-2 border-t pt-2">
					<h3 className="flex items-center gap-2 px-2 text-xs font-medium text-muted-foreground">
						{t('activity.tabs.tasks')}
						{running.tasks > 0 && <Badge variant="outline">{running.tasks}</Badge>}
					</h3>
					<ActivityTasks
						onOpen={(taskId) => {
							setOpen(false);
							navigate(`/settings/tasks/${encodeURIComponent(taskId)}/detail`);
						}}
						onReports={() => {
							setOpen(false);
							navigate('/settings/tasks/inbox');
						}}
					/>
				</section>
			</PopoverContent>
		</Popover>
	);
}
