import type { AgentSessionSummary } from '../../../shared/agent_types';
import type { Bot } from '../../../shared/bot';
import { taskPaused } from '../../../shared/bot_paused';
import type { MemoryService } from '../../../shared/memory_types';
import { loadMessagesBySessionId } from '../../agent/session/session_load_messages_by_session_id';
import { toTextContent } from '../../agent/session/session_to_text_content';
import { currentWorkspace } from '../../workspaces/current';
import { listBots } from '../list';
import { noted } from '../noted';
import { botNotes } from '../notes';

// ponytail: the latest chats, messages and facts only, each cut; page through them when the main agent needs older ones.
const CHATS = 20;
const MESSAGES = 12;
const TEXT = 4000;
const FACTS = 60;
const FACT = 500;

// What the main agent reads of a bot: its chats, its last runs and what it remembers or, of one chat, how it went on last and what
// its terminal shows now.
export async function readBot(
	bot: Bot,
	session: string | undefined,
	{ chats, screen, memory }: { chats: readonly AgentSessionSummary[]; screen: (session: string) => Promise<string | undefined>; memory?: MemoryService }
): Promise<unknown> {
	const view = ({ id, title, delegatedBy, program, lastMessageAtMs, createdAtMs, runStatus, paused, needs }: AgentSessionSummary): object => ({
		session: id,
		title,
		at: new Date(lastMessageAtMs ?? createdAtMs).toISOString(),
		startedBy: delegatedBy ? (listBots().find((item) => item.id === delegatedBy)?.name ?? delegatedBy) : 'user',
		...(program ? { program } : {}),
		...(runStatus ? { runStatus } : {}),
		...(paused ? { paused } : {}),
		...(needs ? { waitsOnUserFor: needs } : {}),
	});
	if (session) {
		const chat = chats.find((item) => item.id === session);
		if (!chat) throw new Error(`bot read: ${bot.name} has no chat with the session "${session}".`);
		const shown = await screen(session);
		return {
			...view(chat),
			messages: loadMessagesBySessionId(session, currentWorkspace().sessions, false)
				.slice(-MESSAGES)
				.map(({ role, content, toolCalls }) => ({ role, text: toTextContent(content).slice(0, TEXT), ...(toolCalls?.length ? { tools: toolCalls.map((call) => call.name) } : {}) })),
			...(shown === undefined ? {} : { screen: shown }),
		};
	}
	const facts = ((await memory?.list().catch(() => [])) ?? [])
		.filter((entry) => !entry.retiredAt)
		.sort((left, right) => (right.createdAt ?? '').localeCompare(left.createdAt ?? ''))
		.map((entry) => entry.fact.slice(0, FACT));
	const paused = (bot.tasks ?? []).filter((task) => task.trigger && taskPaused(bot.runs, task.id)).map((task) => task.id);
	return {
		chats: chats.slice(0, CHATS).map(view),
		runs: (bot.runs ?? []).slice(0, 10),
		...(paused.length ? { pausedTasks: paused } : {}),
		memory: facts.slice(0, FACTS),
		...(facts.length > FACTS ? { olderFactsNotShown: facts.length - FACTS } : {}),
		...(chats.some((chat) => chat.program) ? { notes: noted(botNotes(bot)) } : {}),
	};
}
