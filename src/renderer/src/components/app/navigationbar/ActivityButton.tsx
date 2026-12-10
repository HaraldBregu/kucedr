import { Suspense, lazy, useEffect, useState } from 'react';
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
import { useSpaces } from '@/spaces/context';
import { scoped } from '@/spaces/scoped';
import { ActivityAgents } from './ActivityAgents';
import { ActivityRuns } from './ActivityRuns';
import { ActivityTasks } from './ActivityTasks';

// Loaded when first opened: it brings the session log's Markdown renderer with it.
const ActivityDetails = lazy(() => import('./ActivityDetails').then((module) => ({ default: module.ActivityDetails })));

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
	const [shown, setShown] = useState<string>();
	const title = t('activity.title');
	const live = (session: CodingActivitySession): boolean =>
		session.status === 'running' || session.status === 'waiting';
	// Queued sessions first: ending a running one would start the next in its queue.
	const stoppable = [...sessions.filter((session) => session.status === 'queued'), ...sessions.filter(live)];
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
						{stoppable.length > 0 && (
							<Button
								type="button"
								variant="ghost"
								size="sm"
								className="ml-auto"
								onClick={() => {
									for (const session of stoppable) void window.coder.stopActivity(session.id);
								}}
							>
								{t('activity.stopAll')}
							</Button>
						)}
					</h3>
					<ActivityAgents
						sessions={sessions}
						onOpenChat={(session) => void openChat(session)}
						onDetails={(session) => {
							setOpen(false);
							setShown(session.id);
						}}
					/>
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
			{shown && (
				<Suspense fallback={null}>
					<ActivityDetails
						session={sessions.find((session) => session.id === shown)}
						onClose={() => setShown(undefined)}
					/>
				</Suspense>
			)}
		</Popover>
	);
}
