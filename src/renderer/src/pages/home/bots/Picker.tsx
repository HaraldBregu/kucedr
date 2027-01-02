import { useState, type ReactElement } from 'react';
import { Check, CheckCheck, X, type IconComponent } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export interface PickerGroup {
	readonly title: string;
	readonly icon?: IconComponent;
	readonly items: readonly {
		readonly id: string;
		readonly label: string;
		readonly description?: string;
	}[];
}

// A dropdown of grouped options that stays open while the user ticks several of them.
export function Picker({
	label,
	groups,
	selected,
	onToggle,
	search,
}: {
	readonly label: string;
	readonly groups: readonly PickerGroup[];
	readonly selected: readonly string[];
	readonly onToggle: (ids: readonly string[], on: boolean) => void;
	// Adds a search field and shows at most this many matches.
	readonly search?: number;
}): ReactElement {
	const { t } = useTranslation();
	const [query, setQuery] = useState('');
	const [open, setOpen] = useState(false);
	const items = groups.flatMap((group) => group.items);
	const chosen = items.filter((item) => selected.includes(item.id));
	const needle = query.trim().toLowerCase();
	const named = (item: PickerGroup['items'][number]): boolean =>
		item.label.toLowerCase().includes(needle);
	const described = (item: PickerGroup['items'][number]): boolean =>
		!named(item) && (item.description ?? '').toLowerCase().includes(needle);
	// Name matches come first; descriptions only fill the rest.
	const ranked = needle ? [...items.filter(named), ...items.filter(described)] : items;
	const found = ranked.length;
	const matching = ranked.map((item) => item.id);
	const picked = matching.filter((id) => selected.includes(id));
	const kept = ranked.slice(0, search ?? items.length).map((item) => item.id);
	const shown = groups
		.map((group) => ({
			...group,
			items: group.items
				.filter((item) => kept.includes(item.id))
				.sort((left, right) => kept.indexOf(left.id) - kept.indexOf(right.id)),
		}))
		.filter((group) => group.items.length > 0);
	return (
		<DropdownMenu
			open={open}
			onOpenChange={(next) => {
				setOpen(next);
				if (!next) setQuery('');
			}}
		>
			<DropdownMenuTrigger asChild>
				<Button
					type="button"
					variant="ghost"
					size="sm"
					className="h-8 shrink-0 gap-1.5 px-2 text-sm font-normal text-muted-foreground hover:text-foreground"
					aria-label={label}
				>
					{chosen.length === 0
						? t('bots.none', 'None')
						: t('bots.selected', {
								count: chosen.length,
								total: items.length,
								defaultValue: '{{count}} of {{total}}',
							})}
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent
				align="end"
				className="max-h-80 w-72 overflow-y-auto"
				// Escape closes only this menu, not the dialog around it.
				onKeyDown={(event) => {
					if (event.key === 'Escape') event.stopPropagation();
				}}
			>
				{search !== undefined && (
					<div className="p-1">
						<Input
							autoFocus
							value={query}
							onChange={(event) => setQuery(event.target.value)}
							// Typing stays in the field instead of jumping between menu items.
							onKeyDown={(event) => {
								if (event.key === 'Escape') {
									event.preventDefault();
									setOpen(false);
									setQuery('');
								}
								if (event.key !== 'ArrowDown') event.stopPropagation();
							}}
							placeholder={t('bots.search', 'Search')}
							aria-label={t('bots.search', 'Search')}
							className="h-8 focus-visible:outline-none!"
						/>
					</div>
				)}
				{found > 1 && (
					<>
						<DropdownMenuItem
							disabled={picked.length === found}
							onSelect={(event) => {
								event.preventDefault();
								onToggle(matching.filter((id) => !selected.includes(id)), true);
							}}
						>
							<CheckCheck />
							{t('bots.pickAll', 'Select all')}
						</DropdownMenuItem>
						<DropdownMenuItem
							disabled={picked.length === 0}
							onSelect={(event) => {
								event.preventDefault();
								onToggle(picked, false);
							}}
						>
							<X />
							{t('bots.pickNone', 'Unselect all')}
						</DropdownMenuItem>
						<DropdownMenuSeparator />
					</>
				)}
				{shown.length === 0 && (
					<p className="px-2 py-1.5 text-sm text-muted-foreground">
						{t('bots.noMatches', 'Nothing matches.')}
					</p>
				)}
				{shown.map((group, index) => {
					const ids = group.items.map((item) => item.id);
					const all = ids.every((id) => selected.includes(id));
					const Icon = group.icon;
					return (
						<div key={group.title}>
							{index > 0 && <DropdownMenuSeparator />}
							{shown.length > 1 ? (
								<DropdownMenuItem
									className="font-medium"
									onSelect={(event) => {
										event.preventDefault();
										onToggle(ids, !all);
									}}
								>
									{Icon && <Icon />}
									<span className="flex-1">{group.title}</span>
									{all && <Check />}
								</DropdownMenuItem>
							) : (
								<DropdownMenuLabel className="text-xs text-muted-foreground">
									{group.title}
								</DropdownMenuLabel>
							)}
							{group.items.map((item) => (
								<DropdownMenuItem
									key={item.id}
									title={item.description}
									className={shown.length > 1 ? 'pl-8' : undefined}
									onSelect={(event) => {
										event.preventDefault();
										onToggle([item.id], !selected.includes(item.id));
									}}
								>
									<span className="flex-1 truncate">{item.label}</span>
									{selected.includes(item.id) && <Check />}
								</DropdownMenuItem>
							))}
						</div>
					);
				})}
				{found > (search ?? Infinity) && (
					<p className="px-2 py-1.5 text-xs text-muted-foreground">
						{t('bots.more', {
							count: found - (search ?? 0),
							defaultValue: '{{count}} more, search to narrow',
						})}
					</p>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
