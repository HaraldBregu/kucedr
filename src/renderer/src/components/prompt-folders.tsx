import { useEffect, useId, useState, type KeyboardEvent, type ReactElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useEditorState, type Editor } from '@tiptap/react';
import { Bot as BotIcon, File, Folder } from '@kucedr/icons';
import type { WorkspaceTreeEntry } from '@shared/agent_types';
import type { Bot } from '@shared/bot';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { BOT_HREF } from '@/lib/mention';
import { cn } from '@/lib/utils';

// Typing "@" lists the workspace's folders; picking one puts its path in the text for the agent to look in.
// With the prompt's editor it lists the bots too, and picking one puts a link to it in the prompt.
// In a bot's chat it lists the folders and files of the folder that bot works in instead.
function PromptFolders({
	value,
	onValueChange,
	editor,
	bot,
	children,
}: {
	readonly value?: string;
	readonly onValueChange?: (value: string) => void;
	readonly editor?: Editor | null;
	readonly bot?: string;
	readonly children: ReactNode;
}): ReactElement {
	const { t } = useTranslation();
	const listId = useId();
	const [folders, setFolders] = useState<{ path: string; file: boolean }[]>([]);
	const [bots, setBots] = useState<Bot[]>([]);
	const [selected, setSelected] = useState(0);
	const [dismissed, setDismissed] = useState(false);
	// The caret's paragraph up to the caret, so an "@" opens the list wherever it is typed.
	const caret = useEditorState({
		editor: editor ?? null,
		selector: ({ editor: current }) => {
			if (!current) return null;
			const { $from, empty } = current.state.selection;
			return empty ? $from.parent.textBetween(0, $from.parentOffset, undefined, '\n') : null;
		},
	});
	// ponytail: in a plain text field only an "@" at the end opens the list, not one typed mid-text
	const match = /(^|\s)@(\S*)$/.exec((editor === undefined ? value : caret) ?? '');
	const query = match ? match[2].toLowerCase() : null;
	const active = query !== null;

	useEffect(() => {
		setSelected(0);
		if (query === null) setDismissed(false);
	}, [query]);

	useEffect(() => {
		if (!active) return;
		let current = true;
		if (editor !== undefined)
			void window.bots
				.list()
				.then((list) => current && setBots(list))
				.catch(() => undefined);
		void window.agent
			.listWorkspaceFiles(bot)
			.then((entries) => {
				const list: { path: string; file: boolean }[] = [];
				const walk = (items: readonly WorkspaceTreeEntry[]): void =>
					items.forEach((entry) => {
						const file = entry.type !== 'directory';
						if (file && !bot) return;
						list.push({ path: entry.path.replace(/\\/g, '/'), file });
						walk(entry.children ?? []);
					});
				walk(entries);
				list.sort((a, b) => a.path.split('/').length - b.path.split('/').length);
				if (current) setFolders(list);
			})
			.catch(() => undefined);
		return () => {
			current = false;
		};
	}, [active, editor, bot]);

	const items =
		query === null
			? []
			: [
					...bots
						.filter((bot) => bot.name.toLowerCase().includes(query))
						.map((bot) => ({ key: bot.id, label: bot.name, detail: bot.detail, icon: BotIcon, text: `@${bot.name}`, href: `${BOT_HREF}${bot.id}` })),
					// ponytail: first 50 matches; a bigger tree narrows by typing
					...folders
						.filter((folder) => folder.path.toLowerCase().includes(query))
						.slice(0, 50)
						.map((folder) => ({ key: folder.path, label: folder.path, detail: undefined, icon: folder.file ? File : Folder, text: folder.file ? `@${folder.path}` : `@${folder.path}/`, href: undefined })),
				];
	const open = items.length > 0 && !dismissed;
	useEffect(() => {
		const input = editor?.view.dom;
		if (!open || !input) return;
		input.setAttribute('aria-controls', listId);
		input.setAttribute('aria-activedescendant', `${listId}-${selected}`);
		return () => {
			input.removeAttribute('aria-controls');
			input.removeAttribute('aria-activedescendant');
		};
	}, [open, selected, listId, editor]);

	const pick = (item: (typeof items)[number]): void => {
		if (!match) return;
		if (editor === undefined) return onValueChange?.(`${(value ?? '').slice(0, match.index + match[1].length)}${item.text} `);
		if (!editor) return;
		const { from } = editor.state.selection;
		editor
			.chain()
			.focus()
			.insertContentAt({ from: from - match[2].length - 1, to: from }, [
				{ type: 'text', text: item.text, marks: item.href ? [{ type: 'link', attrs: { href: item.href } }] : [] },
				{ type: 'text', text: ' ' },
			])
			.run();
	};

	const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
		if (!open) return;
		if (event.key === 'ArrowDown') setSelected((selected + 1) % items.length);
		else if (event.key === 'ArrowUp') setSelected((selected + items.length - 1) % items.length);
		else if (event.key === 'Enter' || event.key === 'Tab') pick(items[selected]);
		else if (event.key === 'Escape') setDismissed(true);
		else return;
		event.preventDefault();
		event.stopPropagation();
	};

	return (
		<Popover open={open} onOpenChange={(next) => !next && setDismissed(true)}>
			<PopoverAnchor asChild>
				<div onKeyDownCapture={handleKeyDown}>{children}</div>
			</PopoverAnchor>
			<PopoverContent
				side="top"
				align="start"
				sideOffset={12}
				className="w-80 p-1"
				onOpenAutoFocus={(event) => event.preventDefault()}
				onCloseAutoFocus={(event) => event.preventDefault()}
			>
				<div id={listId} role="listbox" aria-label={t('composer.botsAndFolders', 'Bots and folders')} className="max-h-72 overflow-y-auto">
					{items.map((item, index) => (
						<button
							key={item.key}
							type="button"
							id={`${listId}-${index}`}
							role="option"
							aria-selected={index === selected}
							ref={index === selected ? (element) => element?.scrollIntoView({ block: 'nearest' }) : undefined}
							className={cn(
								'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm outline-none [&_svg]:size-4 [&_svg]:shrink-0',
								index === selected && 'bg-accent text-accent-foreground'
							)}
							onMouseDown={(event) => event.preventDefault()}
							onMouseEnter={() => setSelected(index)}
							onClick={() => pick(item)}
						>
							<item.icon />
							<span className="truncate" title={item.label}>{item.label}</span>
							{item.detail ? <span className="ml-auto truncate text-xs text-muted-foreground">{item.detail}</span> : null}
						</button>
					))}
				</div>
			</PopoverContent>
		</Popover>
	);
}

export { PromptFolders };
