import { useCallback, useEffect, useState, useSyncExternalStore, type CSSProperties, type ReactElement } from 'react';
import { ArrowDown } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { Live } from './live';
import { watchers } from './live';
import { Dot } from './Dot';
import { failed } from './failed';
import { notes } from './notes';
import { Tools } from './Tools';
import type { Block } from './track';

// The space above and left of the terminal's first row, as .xterm has it in index.css.
const above = 8;

// What is drawn over a shell's rows for its commands: a line between them, a dot before each that tells how it ended, a tint on
// one that failed, how long one took, the actions of the one under the pointer, and, while its output is in view and its start is
// not, the command itself at the top. All of it follows the rows as they are painted; a full-screen program has none of it.
export function Blocks({ live }: { readonly live: Live }): ReactElement | null {
	const { t } = useTranslation();
	const { term, track, element } = live;
	const [height, setHeight] = useState(0);
	const [over, setOver] = useState<number>();
	const watch = useCallback(
		(listener: () => void) => {
			const painted = term.onRender(listener);
			watchers.add(listener);
			return () => {
				painted.dispose();
				watchers.delete(listener);
			};
		},
		[term]
	);
	const { active } = term.buffer;
	const look = (): string => {
		const { type, viewportY, length } = term.buffer.active;
		const { blocks, current, selected } = track;
		return [type, viewportY, length, term.rows, blocks.length, blocks[0]?.prompt.id, blocks.at(-1)?.took, blocks.at(-1)?.code, current?.prompt.line, current?.output?.line, selected?.prompt.id].join();
	};
	useSyncExternalStore(watch, look);
	useEffect(() => {
		const screen = element.querySelector('.xterm-screen');
		if (!screen) return;
		const observer = new ResizeObserver(() => setHeight(screen.clientHeight));
		observer.observe(screen);
		const move = (event: MouseEvent): void => {
			// The actions of a command reach over the next one's rows, and stay while the pointer is on them.
			if ((event.target as Element).closest('[data-tools]')) return;
			const { top, height: tall } = screen.getBoundingClientRect();
			setOver(Math.floor(((event.clientY - top) / tall) * term.rows));
		};
		const leave = (): void => setOver(undefined);
		// The pane's own area, which holds this overlay too.
		const area = element.parentElement?.parentElement;
		area?.addEventListener('mousemove', move);
		area?.addEventListener('mouseleave', leave);
		return () => {
			observer.disconnect();
			area?.removeEventListener('mousemove', move);
			area?.removeEventListener('mouseleave', leave);
		};
	}, [element, term]);

	const { current, blocks, selected } = track;
	const cell = height / term.rows;
	const first = active.viewportY;
	const last = first + term.rows;
	const cursor = active.baseY + active.cursorY + 1;
	const all: Block[] = current && !current.output ? [...blocks, current] : blocks;
	const seen = all.flatMap((block) => {
		const from = block.prompt.line;
		const to = block.end ? block.end.line + (block.tail ? 1 : 0) : cursor;
		return from >= 0 && from < last && to > first ? [{ block, from, to, line: Math.max(from, block.input?.line ?? from) }] : [];
	});
	const lines = [...new Set(seen.flatMap(({ from, to }) => [from, to]))].filter((line) => line > first && line < Math.min(last, cursor));
	const top = (line: number): number => above + (line - first) * cell;
	const pinned = seen.find(({ block, line, to }) => block.output && line < first && to > first + 1);
	const pointed = over === undefined ? undefined : seen.find(({ from, to }) => first + over >= from && first + over < to);
	const row: CSSProperties = { fontFamily: term.options.fontFamily, fontSize: term.options.fontSize, lineHeight: `${cell}px` };
	const shows = active.type === 'normal' && cell > 0;

	return (
		<div
			className="pointer-events-none absolute inset-0 overflow-hidden"
			onMouseDown={(event) => event.preventDefault()}
			onWheel={({ nativeEvent }) => element.querySelector('.xterm-screen')?.dispatchEvent(new WheelEvent('wheel', nativeEvent))}
		>
			{shows && lines.map((line) => <div key={line} className="absolute inset-x-0 h-px bg-foreground/10" style={{ top: Math.round(top(line)) }} />)}
			{shows &&
				seen.map(({ block, from, to, line }) => {
					const bad = failed(block);
					const text = active.getLine(line)?.translateToString(true) ?? '';
					const note = notes(block, t);
					const start = Math.max(from, first);
					return (
						<div key={block.prompt.id}>
							{(bad || block === selected) && (
								<div
									className={cn('absolute inset-x-0 border-l-2', block === selected ? 'border-foreground/60 bg-foreground/5' : 'border-destructive/60 bg-destructive/5')}
									style={{ top: from <= first ? 0 : top(from), height: (Math.min(to, last) - start) * cell + (from <= first ? above : 0) }}
								/>
							)}
							{block.output && line >= first && line < last && <Dot live={live} block={block} running={block === current} style={{ top: top(line), height: cell }} />}
							{note && block !== pointed?.block && line >= first && line < last && text.length < term.cols - note.length - 3 && (
								<span className="absolute right-4 text-[11px] text-muted-foreground" style={{ top: top(line), lineHeight: `${cell}px` }}>
									{note}
								</span>
							)}
						</div>
					);
				})}
			{shows && pinned && (
				<button
					type="button"
					title={t('terminal.toCommand', 'Go to the command')}
					className="pointer-events-auto absolute inset-x-0 top-0 truncate border-b border-foreground/10 bg-background pr-4 pl-4 text-left text-foreground/80 hover:text-foreground"
					style={{ ...row, paddingTop: above - 2, paddingBottom: 3 }}
					onClick={() => live.show(pinned.block)}
				>
					{pinned.block.text}
				</button>
			)}
			{shows && pointed?.block.end && <Tools live={live} block={pointed.block} style={{ top: Math.max(pinned ? above + cell + 6 : 4, top(pointed.from) + 2) }} />}
			{shows && first < active.baseY && (
				<Button
					type="button"
					variant="outline"
					size="icon-xs"
					aria-label={t('terminal.toBottom', 'Go to the end')}
					className="pointer-events-auto absolute right-4 bottom-2 rounded-full bg-background shadow-sm dark:bg-background dark:hover:bg-muted"
					onClick={() => live.run('bottom')}
				>
					<ArrowDown />
				</Button>
			)}
		</div>
	);
}
