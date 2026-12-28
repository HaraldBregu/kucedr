import { memo, useEffect, useState, type CSSProperties, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { CodingActivitySession } from '@shared/coding_types';
import { Collapse } from '@/components/app/Collapse';
import { Resize } from '@/components/app/Resize';
import { Button } from '@/components/ui/button';
import { useChatSession } from '@/contexts/chat-session';
import { useWidth } from '@/hooks/width';
import { BotSection } from '../bots/Section';
import { ChatCoding } from '../Coding';
import { Asset } from '../components/Asset';
import { Entry } from '../components/Entry';
import type { ChatLink } from '../components/links';
import { Source } from '../components/Source';
import type { HomeChatMessage } from '../context';
import { ChatFacts } from './Facts';

const SECTIONS: readonly { readonly id: string; readonly kinds: readonly ChatLink['kind'][] }[] = [
	{ id: 'items', kinds: ['file', 'folder'] },
	{ id: 'library', kinds: ['asset'] },
	{ id: 'links', kinds: ['web'] },
];

// The right sidebar of a chat that is not a bot's: what the chat is, and the workspace items, library files, links and coding sessions in it.
export const ChatPanel = memo(function ChatPanel({
	messages,
	links,
	coding,
	previews,
	busy,
	fold = false,
	onPreviews,
	onOpen,
}: {
	readonly messages: readonly HomeChatMessage[];
	readonly links: readonly ChatLink[];
	readonly coding: readonly CodingActivitySession[];
	readonly previews: boolean;
	readonly busy: boolean;
	// Hides the panel while true when it was shown, and shows it again after; the stored choice stays as it is.
	readonly fold?: boolean;
	readonly onPreviews: () => void;
	readonly onOpen: (link: ChatLink) => void;
}): ReactElement | null {
	const { t } = useTranslation();
	const { sessionId, sessionTitle, sessionTitleSessionId } = useChatSession();
	const [hidden, setHidden] = useState(() => localStorage.getItem('chat-panel-hidden') === '1');
	const [foldSeen, setFoldSeen] = useState(fold);
	const [folded, setFolded] = useState(false);
	if (fold !== foldSeen) {
		setFoldSeen(fold);
		if (fold && !hidden) setHidden(true);
		if (!fold && folded && hidden) setHidden(false);
		setFolded(fold && !hidden);
	}
	const size = useWidth('chat-panel-width');
	// The navigation bar's slot for the toggle while the panel is hidden; it is in the page once the panel has mounted.
	const [slot, setSlot] = useState<HTMLElement | null>(null);
	useEffect(() => setSlot(document.getElementById('chat-panel-slot')), []);

	const toggle = (
		<Collapse
			label={t('chat.panel.toggle', 'Toggle chat sidebar')}
			controls="chat-panel"
			hidden={hidden}
			className="max-[999px]:hidden"
			onToggle={() => {
				setHidden(!hidden);
				localStorage.setItem('chat-panel-hidden', hidden ? '0' : '1');
			}}
		/>
	);
	if (hidden) return slot && createPortal(toggle, slot);

	const title = (sessionTitleSessionId === sessionId && sessionTitle?.trim()) || t('settings.chatHistory.untitled', 'Untitled chat');
	const previewable = links.some((link) => link.kind === 'web' && !link.tool && link.route !== 'tor' && link.route !== 'proxy' && link.route !== 'vpn');
	return (
		<aside
			id="chat-panel"
			aria-label={title}
			className="relative flex shrink-0 flex-col border-l border-sidebar-border/60 bg-sidebar text-sidebar-foreground max-[999px]:hidden"
			style={{ width: size.width }}
		>
			<Resize label={t('chat.panel.resize', 'Resize chat sidebar')} {...size} />
			<div className="flex h-12 shrink-0 items-center justify-between gap-2 px-2.5" style={{ WebkitAppRegion: 'drag' } as CSSProperties}>
				<span className="min-w-0 truncate px-1.5 text-xs font-medium">{title}</span>
				{toggle}
			</div>
			<div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2.5 pb-4 [&>*]:shrink-0">
				<BotSection id="chat-details" bare title={t('chat.panel.details', 'Details')}>
					<ChatFacts messages={messages} />
				</BotSection>
				{SECTIONS.map(({ id, kinds }) => {
					const shown = links.filter((link) => (kinds as readonly ChatLink['kind'][]).includes(link.kind));
					if (shown.length === 0) return null;
					return (
						<BotSection key={id} id={`chat-${id}`} bare count={shown.length} title={t(`chat.panel.${id}`)}>
							{id === 'links' && previewable && !previews ? (
								<div className="px-2 pb-1">
									<Button type="button" variant="outline" size="sm" className="w-full" onClick={onPreviews}>
										{t('chat.sources.loadPreviews')}
									</Button>
								</div>
							) : null}
							<ul className="flex min-w-0 flex-col gap-0.5">
								{shown.map((link) => (
									<li key={link.key}>
										{link.kind === 'web' ? (
											<Source link={link} load={previews && !busy} onOpen={() => onOpen(link)} />
										) : link.kind === 'asset' ? (
											<Asset link={link} onOpen={() => onOpen(link)} />
										) : (
											<Entry link={link} onOpen={() => onOpen(link)} />
										)}
									</li>
								))}
							</ul>
						</BotSection>
					);
				})}
				{coding.length > 0 && (
					<BotSection id="chat-coding" bare count={coding.length} title={t('chat.coding.title')}>
						<ChatCoding sessions={coding} />
					</BotSection>
				)}
			</div>
		</aside>
	);
});
