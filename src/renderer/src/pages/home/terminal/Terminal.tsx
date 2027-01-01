import { useCallback, useEffect, useEffectEvent, useRef, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { ChatProgram } from '@shared/terminal';
import { useConfirmation } from '@/components/ui/confirmation';
import { cn } from '@/lib/utils';
import { Actions } from './Actions';
import { dividers } from './dividers';
import { paneDrag } from './drag';
import { frames } from './frames';
import type { Command } from './keys';
import { label } from './label';
import { layout, type Layout } from './layout';
import { shown } from './live';
import { near } from './near';
import { Pane } from './Pane';
import { Recent } from './Recent';
import { resize } from './resize';
import { swap } from './swap';
import { useChats } from './useChats';
import { usePanes } from './usePanes';
import { useShown } from './useShown';

// The terminal of a bot's chat, in panes: the first runs the chat's program, and each pane splits in two, side by side or
// one above the other, the new one a new terminal session of the bot on the same program, listed with the bot's sessions; its
// actions are in the page's header, and each of several panes has a bar over it, as every pane of the drawer has.
// A pane dragged by its bar onto another takes its place, and the other the dragged one's; the line between two panes drags to
// give one more of their space, and evens them on a double click. One pane can be shown alone, the others running on.
export function Terminal({
	program,
	cwd,
	session,
	bot,
	saved,
	marked,
	title,
	onRename,
	first,
	onPanes,
	onAct,
}: {
	readonly program?: ChatProgram;
	readonly cwd?: string;
	readonly session: string;
	// The bot's id, which a split starts a session of.
	readonly bot?: string;
	// The panes as they were laid out before, to start from.
	readonly saved?: Layout;
	// The pane picked in the list, which is the one shown when one is shown alone.
	readonly marked?: string;
	// The name the user gave a pane, and how to give one.
	readonly title?: (id: string) => string | undefined;
	readonly onRename?: (id: string, name: string) => void;
	// The folder and the shell a pane's shell starts with anew.
	readonly first?: (id: string) => { readonly folder?: string; readonly shell?: string } | undefined;
	// Told the panes' ids, in order, whenever they change, how to split or close one, and their layout.
	readonly onPanes?: (ids: string[], change: (id: string, down?: boolean) => void, panes: Layout) => void;
	// Runs the commands that are not the panes' own, and closes one; false when the command does not apply.
	readonly onAct?: (id: string, command: Command) => boolean;
}): ReactElement {
	const [panes, setPanes, ready] = usePanes(session, bot, saved);
	const [over, setOver] = useState<string>();
	const [single, setSingle] = useState<string>();
	const alone = single && (marked ?? single);
	const [recent, setRecent] = useState<string>();
	// The pane last used, which the header's actions are for.
	const [used, setUsed] = useState(session);
	// A split's shell starts in the folder and on the shell of the pane it was split from.
	const starts = useRef<Record<string, { readonly folder?: string; readonly shell?: string }>>({});
	const { t } = useTranslation();
	const { confirm, dialog } = useConfirmation();
	// Splits a pane, or closes it when down is left out.
	const change = useCallback(
		(id: string, down?: boolean): void => {
			setSingle(undefined);
			if (down === undefined) return setPanes((current) => layout(current, id) ?? current);
			const added = crypto.randomUUID();
			const live = shown.get(id);
			if (!bot || program === 'shell') starts.current[added] = live?.shell ? { folder: live.folder(), shell: live.shell } : (first?.(id) ?? {});
			const split = (): void => setPanes((current) => layout(current, id, { id: added, down }) ?? current);
			if (!bot || !program) return split();
			void window.bots
				.start(bot, added, program)
				.then(split)
				.catch(() => undefined);
		},
		[bot, program, first, setPanes]
	);
	const placed = frames(panes);
	const several = placed.length > 1;
	useEffect(() => {
		// Each pane laid out again took the focus.
		if (bot && ready) shown.get(session)?.focus();
	}, [bot, ready, session]);
	useEffect(() => onPanes?.(frames(panes).map(({ id }) => id), change, panes), [panes, onPanes, change]);
	// Ends a pane, once the user is sure when its program is at work.
	const end = async (id: string): Promise<void> => {
		const live = shown.get(id);
		if (live && !live.ended && (live.busy || live.track.current?.output)) {
			// The question gives the focus back to what had it, which is not to be the button that closes.
			live.focus();
			const agreed = await confirm({
				title: t('terminal.killTitle', 'Kill the terminal?'),
				description: t('terminal.killDescription', { command: label(live), defaultValue: 'Still running: {{command}}' }),
				confirmLabel: t('terminal.kill', 'Kill Terminal'),
			});
			if (!agreed) return;
		}
		live?.close(true);
		change(id);
		const rest = placed.find((pane) => pane.id !== id);
		if (rest) setTimeout(() => shown.get(rest.id)?.focus());
	};
	const act = (id: string, command: Command): boolean => {
		switch (command) {
			case 'splitRight':
			case 'splitDown':
				change(id, command === 'splitDown');
				return true;
			case 'maximize':
				if (several) setSingle(alone ? undefined : id);
				return several || Boolean(onAct?.(id, command));
			case 'left':
			case 'right':
			case 'up':
			case 'down': {
				const next = alone ? undefined : near(placed, id, command);
				if (next) shown.get(next)?.focus();
				return several;
			}
			case 'recent':
				if (![...shown.values()].some(({ track }) => track.blocks.length)) return false;
				setRecent(id);
				return true;
			case 'close':
				if (onAct) return onAct(id, command);
				// The chat's own pane stays.
				if (id !== session) void end(id);
				return several;
			default:
				return Boolean(onAct?.(id, command));
		}
	};
	const current = placed.some(({ id }) => id === used) ? used : session;
	const live = useShown(current);
	const chats = useChats(bot);
	const pause = (id: string, paused: boolean): void => {
		if (bot) void window.bots.pause(bot, paused, { session: id }).catch(() => undefined);
	};
	// The page's header comes with this or after it, and anew after a visit to the library.
	const [slot, setSlot] = useState<HTMLElement | null>(null);
	const place = useEffectEvent(() => setSlot(bot ? document.getElementById('terminal-slot') : null));
	useEffect(() => place());

	return (
		<div className="relative min-h-0 flex-1">
			{dialog}
			{slot && (
				<Actions
					live={live}
					slot={slot}
					pane={{ several, closable: current !== session }}
					chat={chats.find(({ id }) => id === current)}
					onPause={(paused) => pause(current, paused)}
				/>
			)}
			{recent && <Recent session={recent} onClose={() => setRecent(undefined)} />}
			{placed.map(({ id, left, top, width, height }) => (
				<div
					key={id}
					className={cn('absolute flex', !alone && left > 0 && 'border-l', !alone && top > 0 && 'border-t', alone && alone !== id && 'hidden')}
					style={alone ? { inset: 0 } : { left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}
					onFocus={() => setUsed(id)}
					onDragOver={(event) => {
						if (!event.dataTransfer.types.includes(paneDrag)) return;
						event.preventDefault();
						setOver(id);
					}}
					onDragLeave={(event) => {
						if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(undefined);
					}}
					onDrop={(event) => {
						const dragged = event.dataTransfer.getData(paneDrag);
						setOver(undefined);
						if (!dragged) return;
						event.preventDefault();
						setPanes((current) => swap(current, dragged, id));
					}}
				>
					<Pane
						program={program}
						cwd={cwd}
						session={id}
						first={(pane) => starts.current[pane] ?? first?.(pane)}
						act={act}
						closable={id !== session || Boolean(onAct)}
						several={several}
						bar={!bot || several}
						title={title?.(id)}
						onRename={onRename && ((name) => onRename(id, name))}
						alone={alone === id}
						paused={chats.find((chat) => chat.id === id)?.paused}
						onResume={() => pause(id, false)}
					/>
					{over === id && <div className="pointer-events-none absolute inset-0 z-20 bg-primary/10" />}
				</div>
			))}
			{!alone &&
				dividers(panes).map(({ path, down, size, left, top, width, height }) => (
					<div
						key={path}
						role="separator"
						aria-orientation={down ? 'horizontal' : 'vertical'}
						className={cn('absolute z-10 hover:bg-primary/30 active:bg-primary/30', down ? 'h-1.5 -translate-y-1/2 cursor-row-resize' : 'w-1.5 -translate-x-1/2 cursor-col-resize')}
						style={down ? { left: `${left}%`, top: `${top + height * size}%`, width: `${width}%` } : { left: `${left + width * size}%`, top: `${top}%`, height: `${height}%` }}
						onDoubleClick={() => setPanes((current) => resize(current, path, 0.5))}
						onPointerDown={(event) => {
							event.preventDefault();
							event.currentTarget.setPointerCapture(event.pointerId);
						}}
						onPointerMove={(event) => {
							const area = event.currentTarget.parentElement?.getBoundingClientRect();
							if (!area || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
							const at = down ? ((event.clientY - area.top) / area.height) * 100 - top : ((event.clientX - area.left) / area.width) * 100 - left;
							const next = Math.min(0.9, Math.max(0.1, at / (down ? height : width)));
							setPanes((current) => resize(current, path, next));
						}}
					/>
				))}
		</div>
	);
}
