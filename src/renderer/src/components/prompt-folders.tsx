import { useEffect, useState, type KeyboardEvent, type ReactElement, type ReactNode } from 'react';
import { Folder } from 'lucide-react';
import type { WorkspaceTreeEntry } from '@shared/agent_types';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

// Typing "@" lists the workspace's folders; picking one puts its path in the prompt for the agent to look in.
function PromptFolders({
	value,
	onValueChange,
	children,
}: {
	readonly value: string;
	readonly onValueChange: (value: string) => void;
	readonly children: ReactNode;
}): ReactElement {
	const [folders, setFolders] = useState<string[]>([]);
	const [selected, setSelected] = useState(0);
	const [dismissed, setDismissed] = useState(false);
	// ponytail: only an "@" at the end of the prompt opens the list, not one typed mid-text
	const match = /(^|\s)@(\S*)$/.exec(value);
	// The editor's markdown escapes characters such as "_" in what was typed.
	const query = match ? match[2].replaceAll('\\', '').toLowerCase() : null;
	const active = query !== null;

	useEffect(() => {
		setSelected(0);
		if (query === null) setDismissed(false);
	}, [query]);

	useEffect(() => {
		if (!active) return;
		let current = true;
		void window.agent
			.listWorkspaceFiles()
			.then((entries) => {
				const list: string[] = [];
				const walk = (items: readonly WorkspaceTreeEntry[]): void =>
					items.forEach((entry) => {
						if (entry.type !== 'directory') return;
						list.push(entry.path.replace(/\\/g, '/'));
						walk(entry.children ?? []);
					});
				walk(entries);
				if (current) setFolders(list);
			})
			.catch(() => undefined);
		return () => {
			current = false;
		};
	}, [active]);

	// ponytail: first 50 matches; a bigger tree narrows by typing
	const items = query === null ? [] : folders.filter((folder) => folder.toLowerCase().includes(query)).slice(0, 50);
	const open = items.length > 0 && !dismissed;

	const pick = (folder: string): void => {
		if (match) onValueChange(`${value.slice(0, match.index + match[1].length)}@${folder}/ `);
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
				<div role="listbox" aria-label="Folders" className="max-h-72 overflow-y-auto">
					{items.map((folder, index) => (
						<button
							key={folder}
							type="button"
							role="option"
							aria-selected={index === selected}
							ref={index === selected ? (element) => element?.scrollIntoView({ block: 'nearest' }) : undefined}
							className={cn(
								'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm outline-none [&_svg]:size-4 [&_svg]:shrink-0',
								index === selected && 'bg-accent text-accent-foreground'
							)}
							onMouseDown={(event) => event.preventDefault()}
							onMouseEnter={() => setSelected(index)}
							onClick={() => pick(folder)}
						>
							<Folder />
							<span className="truncate" title={folder}>{folder}</span>
						</button>
					))}
				</div>
			</PopoverContent>
		</Popover>
	);
}

export { PromptFolders };
