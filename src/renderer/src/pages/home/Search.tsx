import { useEffect, useReducer, useRef, useState, type RefObject } from 'react';
import { Search } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import type { StickToBottomContext } from '@/hooks/use-stick-to-bottom';

export function ChatSearch({ scroll, active, refreshKey, initialQuery, initialPosition }: {
	readonly scroll: RefObject<StickToBottomContext | null>;
	readonly active: boolean;
	readonly refreshKey: unknown;
	readonly initialQuery: string;
	readonly initialPosition?: number;
}): React.JSX.Element {
	const { t } = useTranslation();
	const [query, setQuery] = useState(initialQuery);
	const [index, setIndex] = useState(0);
	const [count, setCount] = useState(0);
	const [hit, setHit] = useState<Node>();
	const [drawn, redrawn] = useReducer((times: number) => times + 1, 0);
	const ranges = useRef<Range[]>([]);
	const target = useRef(initialPosition);
	const needle = active ? query.trim() : '';
	useEffect(() => {
		const content = scroll.current?.contentRef.current;
		const found: Range[] = [];
		if (content && needle) {
			// ponytail: rescans every rendered text node per change and misses matches split across inline elements or inside collapsed sections; index message text instead if chats get huge
			const pattern = new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
			const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
			for (let node = walker.nextNode(); node; node = walker.nextNode()) {
				if (!node.parentElement?.checkVisibility()) continue;
				for (const match of (node.textContent ?? '').matchAll(pattern)) {
					const range = new Range();
					range.setStart(node, match.index);
					range.setEnd(node, match.index + match[0].length);
					found.push(range);
				}
			}
		}
		const position = target.current;
		let at = -1;
		if (content && position !== undefined) {
			const message = Array.from(content.querySelectorAll<HTMLElement>('[data-chat-turn],[data-chat-response]')).findLast(({ dataset }) => Number(dataset.chatPosition ?? dataset.chatResponse?.split('-history-')[1]) <= position);
			at = message ? found.findIndex((range) => message.contains(range.startContainer)) : -1;
			if (at >= 0) setIndex(at);
		}
		ranges.current = found;
		setCount(found.length);
		setHit(found[Math.max(at, 0)]?.startContainer);
		CSS.highlights.set('chat-search', new Highlight(...found));
		return () => { CSS.highlights.delete('chat-search'); };
	}, [scroll, needle, refreshKey, drawn]);
	useEffect(() => {
		const viewport = scroll.current?.scrollRef.current;
		const content = scroll.current?.contentRef.current;
		const range = ranges.current[index];
		if (!viewport || !content || !range) return;
		const current = new Highlight(range);
		current.priority = 1;
		CSS.highlights.set('chat-search-current', current);
		scroll.current?.stopScroll();
		// Pictures that were only drawn now get their size late, so for a moment, until the user moves, the place is found again each time.
		const observer = new ResizeObserver(() => {
			if (!range.collapsed) viewport.scrollTo({ top: viewport.scrollTop + range.getBoundingClientRect().top - viewport.getBoundingClientRect().top - viewport.clientHeight / 3, behavior: 'instant' });
		});
		observer.observe(content);
		// What was found is gone once its text is drawn anew, as code is when it gets its colours.
		const changes = new MutationObserver(redrawn);
		changes.observe(content, { childList: true, subtree: true });
		const stop = (): void => {
			observer.disconnect();
			changes.disconnect();
		};
		const timer = window.setTimeout(stop, 2000);
		// The key or click that opened the hit may still be on its way here.
		const since = performance.now();
		const settle = (event: Event): void => {
			if (event.timeStamp > since) stop();
		};
		const moves = new AbortController();
		for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) window.addEventListener(type, settle, { passive: true, signal: moves.signal });
		return () => {
			stop();
			window.clearTimeout(timer);
			moves.abort();
			CSS.highlights.delete('chat-search-current');
		};
	}, [scroll, needle, index, hit]);
	return (
		<div className="relative mx-3 mb-3">
			<Search className="pointer-events-none absolute top-1/2 left-2.5 z-10 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
			<Input
				type="search"
				value={query}
				placeholder={t('chat.search')}
				aria-label={t('chat.search')}
				className="h-8 pr-12 pl-8 [&::-webkit-search-cancel-button]:hidden"
				onChange={(event) => {
					target.current = undefined;
					setQuery(event.target.value);
					setIndex(0);
				}}
				onKeyDown={(event) => {
					if (event.key !== 'Enter' || !count) return;
					event.preventDefault();
					target.current = undefined;
					setIndex((Math.min(index, count - 1) + (event.shiftKey ? count - 1 : 1)) % count);
				}}
			/>
			{needle && <span className="pointer-events-none absolute inset-y-0 right-2.5 z-10 flex items-center text-xs tabular-nums text-muted-foreground" aria-live="polite">{count ? Math.min(index, count - 1) + 1 : 0}/{count}</span>}
		</div>
	);
}
