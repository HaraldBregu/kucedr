import { useEffect, useState, type ReactElement } from 'react';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { AgentSessionSummary } from '@shared/agent_types';
import type { Bot } from '@shared/bot';
import { DEFAULT_WORKSPACE } from '@shared/workspaces_types';
import { BotAvatarView } from '@/components/app/bots/avatar';
import { Button } from '@/components/ui/button';
import { useChatSession } from '@/contexts/chat-session';
import { models, providers } from '@/lib/providers';
import { Harness } from '@/pages/home/Harness';
import { BotRow } from '@/pages/home/bots/Row';
import { BotSection } from '@/pages/home/bots/Section';
import { ago } from '@/pages/home/bots/ago';
import { newChat } from '@/pages/home/bots/start';
import { describeTrigger } from '@/pages/home/bots/triggers/describe';
import { useWorkspaces } from './spaces';

// The right sidebar of the bots window: who the bot is, where it lives, what answers for it, its chats and what it does on its own.
export function Details({ bot }: { readonly bot: Bot }): ReactElement {
	const { t, i18n } = useTranslation();
	const { sessionId, setSessionId } = useChatSession();
	const [chats, setChats] = useState<AgentSessionSummary[]>([]);
	const workspaces = useWorkspaces();
	const [harness, setHarness] = useState<string>();
	const harnessId = bot.harness?.id;
	useEffect(() => {
		let active = true;
		setHarness(undefined);
		if (!harnessId) return;
		void window.coding
			.listHarnesses()
			.then((list) => {
				if (active) setHarness(list.find((item) => item.id === harnessId)?.name);
			})
			.catch(() => undefined);
		return () => {
			active = false;
		};
	}, [harnessId]);

	useEffect(() => {
		let active = true;
		const load = (): void =>
			void window.bots
				.sessions(bot.id)
				.then((list) => {
					if (active) setChats(list);
				})
				.catch(() => undefined);
		setChats([]);
		load();
		const off = window.agent.onSessionsChanged(load);
		return () => {
			active = false;
			off();
		};
	}, [bot.id]);

	const workspace = bot.workspace ?? DEFAULT_WORKSPACE;
	const provider = providers().find((item) => item.id === bot.model?.providerId)?.name;
	const model = models().find((item) => item.id === bot.model?.modelId && item.provider.id === bot.model.providerId)?.name ?? bot.model?.modelId;

	return (
		<aside
			id="bot-details"
			aria-label={bot.name}
			className="flex w-72 shrink-0 flex-col max-[999px]:hidden"
		>
			<div className="flex shrink-0 flex-col items-center gap-2 p-3 pt-12 text-center">
				<BotAvatarView avatar={bot.avatar} className="size-16" />
				<h2 className="text-sm font-medium">{bot.name}</h2>
				{bot.detail?.trim() && <p className="text-sm text-muted-foreground">{bot.detail.trim()}</p>}
			</div>
			<div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3 pt-1">
				{/* Label over value: side by side they overlap in a sidebar this narrow. */}
				<dl className="grid shrink-0 gap-3 rounded-xl bg-muted/50 p-3">
					<div className="min-w-0">
						<dt className="text-xs text-muted-foreground">{t('bots.workspace', 'Workspace')}</dt>
						<dd className="text-sm break-words">
							{workspace === DEFAULT_WORKSPACE ? t('spaces.personal') : (workspaces.find((item) => item.id === workspace)?.name ?? workspace)}
						</dd>
					</div>
					<div className="min-w-0">
						<dt className="text-xs text-muted-foreground">{bot.harness ? t('bots.harness', 'Harness') : t('bots.model', 'Model')}</dt>
						{bot.harness ? (
							<dd className="-ml-2 flex min-w-0 pt-0.5 text-sm">
								<Harness harness={{ id: bot.harness.id, name: harness ?? bot.harness.id, modelId: bot.harness.modelId }} />
							</dd>
						) : (
							<dd className="text-sm break-words">{model ? [provider, model].filter(Boolean).join(' · ') : t('bots.harnessModel', 'Default')}</dd>
						)}
					</div>
				</dl>
				<BotSection
					title={t('bots.chatList', 'Chats')}
					action={
						<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							aria-label={t('navigationBar.newChat', 'New chat')}
							title={t('navigationBar.newChat', 'New chat')}
							onClick={() => void newChat(bot).then(setSessionId).catch(() => undefined)}
						>
							<Plus />
						</Button>
					}
				>
					{chats.length === 0 && <BotRow title={<span className="text-muted-foreground">{t('bots.noChats', 'No chats yet')}</span>} />}
					{chats.map((chat) => (
						<BotRow
							key={chat.id}
							onClick={() => setSessionId(chat.id)}
							title={
								<span className={chat.id === sessionId ? 'line-clamp-2 font-medium' : 'line-clamp-2'}>
									{chat.title?.trim() || t('settings.chatHistory.untitled', 'Untitled')}
								</span>
							}
						>
							<span className="shrink-0 text-xs text-muted-foreground">{ago(chat.lastMessageAtMs ?? chat.updatedAtMs ?? chat.createdAtMs, i18n.language)}</span>
						</BotRow>
					))}
				</BotSection>
				{bot.tasks && bot.tasks.length > 0 && (
					<BotSection title={t('bots.backgroundTasks', 'Background tasks')}>
						{/* ponytail: no bot list here, so a task started by another bot reads "another bot", not its name */}
						{bot.tasks.map((task) => (
							<BotRow key={task.id} title={<span className="line-clamp-2">{task.text}</span>} hint={describeTrigger(task.trigger, [], t)} />
						))}
					</BotSection>
				)}
			</div>
		</aside>
	);
}
