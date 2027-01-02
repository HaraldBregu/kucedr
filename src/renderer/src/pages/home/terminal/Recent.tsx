import type { ReactElement } from 'react';
import { defaultFilter } from 'cmdk';
import { Folder, SquareChevronRight } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { shown } from './live';
import { quote } from './quote';

const maximum = 200;

// The commands run in the window's terminals and the folders they ran in, the latest first, to search. One picked is put at the
// prompt of the terminal it was opened for, to change or run.
export function Recent({ session, onClose }: { readonly session: string; readonly onClose: () => void }): ReactElement {
	const { t } = useTranslation();
	const blocks = [...shown.values()].flatMap(({ track }) => track.blocks).sort((a, b) => (b.started ?? 0) - (a.started ?? 0));
	const commands = [...new Set(blocks.map(({ text }) => text).filter(Boolean))].slice(0, maximum);
	const folders = [...new Set(blocks.flatMap(({ folder }) => folder ?? []))].slice(0, maximum);
	const groups = [
		{ name: t('terminal.commands', 'Commands'), items: commands.map((text) => ({ text, insert: text })), Icon: SquareChevronRight },
		{ name: t('terminal.folders', 'Folders'), items: folders.map((text) => ({ text, insert: `cd ${quote(text)}` })), Icon: Folder },
	];
	const title = t('terminal.recent', 'Recent Commands');
	// The dialog keeps the focus until it is gone.
	const close = (insert?: string): void => {
		onClose();
		setTimeout(() => {
			const live = shown.get(session);
			if (insert === undefined) live?.focus();
			else live?.insert(insert);
		});
	};
	return (
		<CommandDialog
			open
			onOpenChange={(open) => !open && close()}
			label={title}
			loop
			// A value starts with its group's name, which is not searched.
			filter={(value, search) => defaultFilter(value.slice(value.indexOf(' ') + 1), search)}
		>
			<CommandInput placeholder={t('terminal.searchRecent', 'Search recent commands and folders')} />
			<CommandList>
				<CommandEmpty>{t('terminal.noMatches', 'No results')}</CommandEmpty>
				{groups.map(({ name, items, Icon }) =>
					items.length ? (
						<CommandGroup key={name} heading={name}>
							{items.map(({ text, insert }) => (
								<CommandItem
									key={text}
									value={`${name} ${text}`}
									onSelect={() => close(insert)}
								>
									<Icon className="size-4" aria-hidden="true" />
									<span className="truncate font-code">{text}</span>
								</CommandItem>
							))}
						</CommandGroup>
					) : null
				)}
			</CommandList>
		</CommandDialog>
	);
}
