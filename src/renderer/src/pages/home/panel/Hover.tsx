import { useEffect, useRef, useState, type ReactElement, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { ChatLink } from '../components/links';
import { ChatLinks } from './Links';

const EDGE = 32;
const MAX_MARKS = 8;

export function HoverLinks({
	area,
	composer,
	links,
	previews,
	busy,
	onPreviews,
	onOpen,
}: {
	readonly area: RefObject<HTMLDivElement | null>;
	readonly composer: RefObject<HTMLDivElement | null>;
	readonly links: readonly ChatLink[];
	readonly previews: boolean;
	readonly busy: boolean;
	readonly onPreviews: () => void;
	readonly onOpen: (link: ChatLink) => void;
}): ReactElement {
	const { t } = useTranslation();
	const [open, setOpen] = useState(false);
	const panel = useRef<HTMLElement>(null);
	useEffect(() => {
		const element = area.current;
		if (!element) return;
		const move = (event: MouseEvent): void => {
			if (event.buttons !== 0) return;
			const target = event.target as Node;
			const beside = event.clientX >= element.getBoundingClientRect().right - EDGE && !composer.current?.contains(target);
			setOpen(beside || Boolean(panel.current?.contains(target)));
		};
		const leave = (): void => setOpen(false);
		element.addEventListener('mousemove', move);
		element.addEventListener('mouseleave', leave);
		return () => {
			element.removeEventListener('mousemove', move);
			element.removeEventListener('mouseleave', leave);
		};
	}, [area, composer]);
	if (!open)
		return (
			<div aria-hidden="true" data-slot="hover-links-hint" className="pointer-events-none absolute right-3 top-1/2 z-10 flex -translate-y-1/2 flex-col gap-1.5">
				{links.slice(0, MAX_MARKS).map((link) => (
					<span key={link.key} className="h-0.5 w-3 rounded-full bg-muted-foreground/50" />
				))}
			</div>
		);
	return (
		<aside
			ref={panel}
			id="chat-hover-links"
			aria-label={t('chat.panel.details', 'Details')}
			className="absolute right-4 top-14 z-30 flex max-h-[calc(100%-var(--composer-height,7rem)-4.5rem)] w-80 max-w-[calc(100%-2rem)] animate-in flex-col gap-3 overflow-y-auto overscroll-contain rounded-xl border border-border bg-sidebar px-1.5 py-2 text-sidebar-foreground shadow-lg fade-in delay-150 fill-mode-both [&>*]:shrink-0"
		>
			<ChatLinks
				links={links}
				previews={previews}
				busy={busy}
				onPreviews={onPreviews}
				onOpen={(link) => {
					setOpen(false);
					onOpen(link);
				}}
			/>
		</aside>
	);
}
