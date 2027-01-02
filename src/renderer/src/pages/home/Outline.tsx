import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useStickToBottomContext } from '@/hooks/use-stick-to-bottom';
import type { HomeChatMessage } from './context/state';
import { Mark } from './Mark';

const PREVIEW_CHARS = 400;

export function ChatOutline({ messages, onAll }: { readonly messages: readonly HomeChatMessage[]; readonly onAll: () => void }): React.JSX.Element | null {
	const { t } = useTranslation();
	const { scrollRef, contentRef, stopScroll } = useStickToBottomContext();
	const [active, setActive] = useState<string>();
	const [hovered, setHovered] = useState<number | null>(null);
	const clicked = useRef<string | null>(null);
	const turns = useMemo(() => {
		const found: { id: string; title: string; responses: string[] }[] = [];
		let current: (typeof found)[number] | undefined;
		for (const message of messages) {
			if (message.role === 'agent') current?.responses.push(message.content);
			if (message.role !== 'user') continue;
			current = undefined;
			if (!message.content.trim() && !message.attachments?.length) continue;
			current = {
				id: message.id,
				title: message.content.trim() || message.attachments?.map((attachment) => attachment.name).join(', ') || t('settings.models.details.attachments', 'Attachments'),
				responses: [],
			};
			found.push(current);
		}
		return found.map(({ responses, ...turn }) => ({ ...turn, response: responses.join('\n').trim().slice(0, PREVIEW_CHARS) }));
	}, [messages, t]);
	const ids = turns.map((turn) => turn.id).join();
	useEffect(() => {
		const viewport = scrollRef.current;
		if (!viewport) return;
		const order = ids.split(',');
		const update = (): void => {
			if (clicked.current && viewport.scrollTop + viewport.clientHeight >= viewport.scrollHeight - 2) {
				setActive(clicked.current);
				return;
			}
			const top = viewport.getBoundingClientRect().top + 48;
			const anchors = Array.from(contentRef.current?.querySelectorAll<HTMLElement>('[data-chat-turn]') ?? []);
			// With no question drawn above, what is seen answers the one before the first that is drawn.
			const next = anchors[0] ? order.indexOf(anchors[0].dataset.chatTurn ?? '') : order.length;
			setActive(anchors.findLast((anchor) => anchor.getBoundingClientRect().top <= top)?.dataset.chatTurn ?? order[Math.max(0, next - 1)]);
		};
		const release = (): void => { clicked.current = null; };
		update();
		viewport.addEventListener('scroll', update, { passive: true });
		viewport.addEventListener('wheel', release, { passive: true });
		viewport.addEventListener('touchstart', release, { passive: true });
		viewport.addEventListener('keydown', release);
		return () => {
			viewport.removeEventListener('scroll', update);
			viewport.removeEventListener('wheel', release);
			viewport.removeEventListener('touchstart', release);
			viewport.removeEventListener('keydown', release);
		};
	}, [scrollRef, contentRef, ids]);
	const open = useCallback((id: string): void => {
		const viewport = scrollRef.current;
		if (!viewport) return;
		const place = (): number | undefined => {
			const anchor = Array.from(contentRef.current?.querySelectorAll<HTMLElement>('[data-chat-turn]') ?? []).find((element) => element.dataset.chatTurn === id);
			return anchor && viewport.scrollTop + anchor.getBoundingClientRect().top - viewport.getBoundingClientRect().top - 24;
		};
		stopScroll();
		const before = viewport.scrollHeight;
		// So near the beginning of what is drawn, older messages would be drawn on the way and move the place.
		if ((place() ?? 0) < 1100) flushSync(onAll);
		const top = place();
		if (top === undefined) return;
		clicked.current = id;
		setActive(id);
		// Pictures that were only drawn now get their size late: on the way they would move the place, once there the browser keeps it.
		viewport.scrollTo({ top, behavior: viewport.scrollHeight !== before || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
	}, [scrollRef, contentRef, stopScroll, onAll]);
	if (turns.length < 2) return null;
	return (
		<nav aria-label={t('chat.outline', 'Conversation outline')} onMouseLeave={() => setHovered(null)} className="no-scrollbar absolute left-1 top-1/2 z-10 max-h-[50%] -translate-y-1/2 overflow-y-auto py-2">
			{turns.map((turn, index) => (
				<Mark
					key={turn.id}
					id={turn.id}
					title={turn.title}
					response={turn.response}
					index={index}
					active={active === turn.id}
					width={hovered === index ? 'w-7' : hovered !== null && Math.abs(hovered - index) === 1 ? 'w-5' : 'w-3'}
					onHover={setHovered}
					onOpen={open}
				/>
			))}
		</nav>
	);
}
