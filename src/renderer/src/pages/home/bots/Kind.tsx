import type { ReactElement } from 'react';
import { Bot as BotIcon, ListTodo, MessageSquare, SquareTerminal } from '@kucedr/icons';
import type { AgentSessionSummary } from '@shared/agent_types';
import type { BotRun } from '@shared/bot';
import type { CodingHarnessInfo } from '@shared/coding_types';
import { ProgramIcon } from './Icon';

// What starts a bot's own background task; any other starter handed the bot its work.
const TRIGGERS: readonly string[] = ['manual', 'board', 'schedule', 'start', 'files', 'webhook', 'page', 'event', 'task', 'device'] satisfies readonly BotRun['trigger'][];

// A chat's icon by its kind: the coding agent it runs on, the user's shell, a background task run, work handed over, or a chat
// with the user.
export function ChatIcon({ chat, program, agents = [] }: { readonly chat: AgentSessionSummary; readonly program?: string; readonly agents?: readonly CodingHarnessInfo[] }): ReactElement {
	if (program && program !== 'shell') return <ProgramIcon program={program} agents={agents} />;
	const Icon = program ? SquareTerminal : !chat.delegatedBy ? MessageSquare : TRIGGERS.includes(chat.delegatedBy) ? ListTodo : BotIcon;
	return <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />;
}
