import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useStickToBottomContext } from '@/hooks/use-stick-to-bottom';
import { cn } from '@/lib/utils';
import type { HomeChatMessage } from './context/state';

export function ChatOutline({ messages }: { readonly messages: readonly HomeChatMessage[] }): React.JSX.Element | null {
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
		return found.map(({ responses, ...turn }) => ({ ...turn, response: responses.join('\n').trim() }));
	}, [messages, t]);
	const first = turns[0]?.id;
	const ids = turns.map((turn) => turn.id).join();
	useEffect(() => {
		const viewport = scrollRef.current;
		if (!viewport) return;
		const update = (): void => {
			if (clicked.current && viewport.scrollTop + viewport.clientHeight >= viewport.scrollHeight - 2) {
				setActive(clicked.current);
				return;
			}
			const top = viewport.getBoundingClientRect().top + 48;
			const anchors = Array.from(contentRef.current?.querySelectorAll<HTMLElement>('[data-chat-turn]') ?? []);
			setActive(anchors.findLast((anchor) => anchor.getBoundingClientRect().top <= top)?.dataset.chatTurn ?? first);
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
	}, [scrollRef, contentRef, first, ids]);
	if (turns.length < 2) return null;
	return (
		<nav aria-label={t('chat.outline', 'Conversation outline')} onMouseLeave={() => setHovered(null)} className="absolute left-1 top-1/2 z-10 max-h-[50%] -translate-y-1/2 overflow-y-auto py-2">
			{turns.map((turn, index) => (
				<Tooltip key={turn.id}>
					<TooltipTrigger delay={0} render={
						<button
							type="button"
							aria-label={turn.title}
							aria-current={active === turn.id ? 'location' : undefined}
							onMouseEnter={() => setHovered(index)}
							className="group flex h-2 w-11 items-center rounded-sm px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
							onClick={() => {
								const viewport = scrollRef.current;
								const anchor = Array.from(contentRef.current?.querySelectorAll<HTMLElement>('[data-chat-turn]') ?? []).find((element) => element.dataset.chatTurn === turn.id);
								if (!viewport || !anchor) return;
								stopScroll();
								clicked.current = turn.id;
								setActive(turn.id);
								viewport.scrollTo({ top: viewport.scrollTop + anchor.getBoundingClientRect().top - viewport.getBoundingClientRect().top - 24, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
							}}
						>
							<span aria-hidden className={cn('h-0.5 shrink-0 rounded-full transition-[width,background-color] duration-150 motion-reduce:transition-none group-hover:bg-foreground group-focus-visible:bg-foreground', active === turn.id ? 'bg-foreground' : 'bg-muted-foreground/30', hovered === index ? 'w-7' : hovered !== null && Math.abs(hovered - index) === 1 ? 'w-5' : 'w-3')} />
						</button>
					} />
					<TooltipContent side="right" sideOffset={8} showArrow={false} className="block w-80 max-w-[calc(100vw-4rem)] rounded-xl border bg-popover p-3 text-sm text-popover-foreground shadow-lg">
						<p className="line-clamp-2 font-medium">{turn.title}</p>
						{turn.response && <p className="mt-1 line-clamp-3 text-muted-foreground">{turn.response}</p>}
					</TooltipContent>
				</Tooltip>
			))}
		</nav>
	);
}
