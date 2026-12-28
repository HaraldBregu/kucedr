import { memo, useEffect, useState, type CSSProperties, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { CodingActivitySession } from '@shared/coding_types';
import { Collapse } from '@/components/app/Collapse';
import { Button } from '@/components/ui/button';
import { ResizableHandle, ResizablePanel } from '@/components/ui/resizable';
import { useChatSession } from '@/contexts/chat-session';
import { BotSection } from '../bots/Section';
import { ChatCoding } from '../Coding';
import { Asset } from '../components/Asset';
import { Entry } from '../components/Entry';
import type { ChatLink } from '../components/links';
import { Source } from '../components/Source';

const SECTIONS: readonly { readonly id: string; readonly kinds: readonly ChatLink['kind'][] }[] = [
	{ id: 'items', kinds: ['file', 'folder'] },
	{ id: 'library', kinds: ['asset'] },
	{ id: 'links', kinds: ['web'] },
];

export const ChatPanel = memo(function ChatPanel({
	links,
	coding,
	previews,
	busy,
	hidden,
	onToggle,
	onPreviews,
	onOpen,
}: {
	readonly links: readonly ChatLink[];
	readonly coding: readonly CodingActivitySession[];
	readonly previews: boolean;
	readonly busy: boolean;
	readonly hidden: boolean;
	readonly onToggle: () => void;
	readonly onPreviews: () => void;
	readonly onOpen: (link: ChatLink) => void;
}): ReactElement | null {
	const { t } = useTranslation();
	const { sessionId, sessionTitle, sessionTitleSessionId } = useChatSession();
	const [slot, setSlot] = useState<HTMLElement | null>(null);
	useEffect(() => setSlot(document.getElementById('chat-panel-slot')), []);

	const toggle = (
		<Collapse
			label={t('chat.panel.toggle', 'Toggle chat sidebar')}
			controls="chat-panel"
			hidden={hidden}
			className="max-[999px]:hidden"
			onToggle={onToggle}
		/>
	);
	if (hidden) return slot && createPortal(toggle, slot);

	const title = (sessionTitleSessionId === sessionId && sessionTitle?.trim()) || t('settings.chatHistory.untitled', 'Untitled chat');
	const previewable = links.some((link) => link.kind === 'web' && !link.tool && link.route !== 'tor' && link.route !== 'proxy' && link.route !== 'vpn');
	return (
		<>
		<ResizableHandle aria-label={t('chat.panel.resize', 'Resize chat sidebar')} />
		<ResizablePanel id="home-chat-panel" defaultSize={384} minSize={240} maxSize={640} groupResizeBehavior="preserve-pixel-size" className="min-w-0">
		<aside
			id="chat-panel"
			aria-label={title}
			className="relative flex h-full flex-col bg-sidebar text-sidebar-foreground"
		>
			<div className="flex h-12 shrink-0 items-center justify-between gap-2 px-2.5" style={{ WebkitAppRegion: 'drag' } as CSSProperties}>
				<span className="min-w-0 truncate px-1.5 text-xs font-medium">{title}</span>
				{toggle}
			</div>
			<div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2.5 pb-4 [&>*]:shrink-0">
				{SECTIONS.map(({ id, kinds }) => {
					const shown = links.filter((link) => kinds.includes(link.kind));
					if (shown.length === 0) return null;
					return (
						<BotSection key={id} id={`chat-${id}`} bare count={shown.length} title={t(`chat.panel.${id}`)}>
							{id === 'links' && previewable && !previews ? (
								<div className="px-3 pb-1">
									<Button type="button" variant="outline" size="sm" className="w-full" onClick={onPreviews}>
										{t('chat.sources.loadPreviews')}
									</Button>
								</div>
							) : null}
							<ul className="flex min-w-0 flex-col gap-0.5 px-1">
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
		</ResizablePanel>
		</>
	);
});
