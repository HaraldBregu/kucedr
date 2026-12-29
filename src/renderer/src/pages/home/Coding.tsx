import { useState } from 'react';
import { ChevronDown, Pause, Play } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { CodingActivitySession } from '@shared/coding_types';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Compare } from './components/Compare';
import { codingRows } from './components/pairs';
import { Transcript } from './components/Transcript';
import { codingUsage } from './components/usage';

// The coding-agent sessions linked to this chat, newest first; each opens to its full transcript.
export function ChatCoding({ sessions }: { readonly sessions: readonly CodingActivitySession[] }): React.JSX.Element {
	const { t, i18n } = useTranslation();
	const [error, setError] = useState('');
	return (
		<Card id="chat-information" aria-label={t('chat.coding.title')} className="no-scrollbar max-h-full min-h-0 gap-0 overflow-y-auto border border-border py-0 shadow-sm ring-0">
			{error ? <p role="alert" className="shrink-0 px-4 pt-3 text-xs text-destructive">{error}</p> : null}
			{codingRows(sessions).map((row) => {
				if (Array.isArray(row)) return <Compare key={row[0].id} sessions={row as readonly [CodingActivitySession, CodingActivitySession]} />;
				const session = row as CodingActivitySession;
				const running = session.status === 'running' || session.status === 'waiting' || session.status === 'queued';
				const resumable = session.status === 'cancelled' || session.status === 'failed';
				const control = t(running ? 'chat.coding.pause' : 'chat.coding.resume');
				const usage = codingUsage(session, t, i18n.language);
				return (
				<Collapsible key={session.id} className="flex shrink-0 flex-col">
					<div className="flex items-start">
						<CollapsibleTrigger render={<Button variant="ghost" className="group h-auto min-w-0 flex-1 items-start justify-between gap-2 rounded-none py-3 pr-2 pl-4 text-left text-sm font-normal hover:bg-transparent aria-expanded:bg-transparent" />}>
							<span className="flex min-w-0 flex-col gap-0.5">
								<span className="line-clamp-2 whitespace-normal break-words">{session.task}</span>
								<span className="text-xs text-muted-foreground">
									{[session.harness, t(`activity.status.${session.status}`), usage].filter(Boolean).join(' · ')}
								</span>
							</span>
							<ChevronDown className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-data-open:rotate-180" aria-hidden />
						</CollapsibleTrigger>
						{running || resumable ? (
							<Tooltip>
								<TooltipTrigger
									render={
										<Button
											type="button"
											variant="ghost"
											size="icon-sm"
											className="mt-2.5 mr-2 shrink-0 rounded-full text-muted-foreground"
											aria-label={control}
											onClick={() => {
												setError('');
												void (running ? window.coder.stopActivity(session.id) : window.coder.resumeActivity(session.id)).catch(
													(reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason))
												);
											}}
										>
											{running ? <Pause className="size-4" /> : <Play className="size-4" />}
										</Button>
									}
								/>
								<TooltipContent side="left">{control}</TooltipContent>
							</Tooltip>
						) : null}
					</div>
					<CollapsibleContent>
						<Transcript session={session} />
					</CollapsibleContent>
				</Collapsible>
				);
			})}
		</Card>
	);
}
