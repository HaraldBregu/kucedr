import { useState, type ReactElement } from 'react';
import { Check, ChevronDown, X, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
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
	readonly icon?: LucideIcon;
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
	empty,
	search,
}: {
	readonly label: string;
	readonly groups: readonly PickerGroup[];
	readonly selected: readonly string[];
	readonly onToggle: (ids: readonly string[], on: boolean) => void;
	readonly empty: string;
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
		<div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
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
						variant="outline"
						className="h-auto min-h-9 w-full justify-between gap-2 px-3 py-1.5 font-normal"
						aria-label={label}
					>
						<span className="min-w-0 truncate text-left text-muted-foreground">
							{chosen.length === 0 ? empty : t('bots.choose', 'Choose…')}
						</span>
						<span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
							{t('bots.selected', {
								count: chosen.length,
								total: items.length,
								defaultValue: '{{count}} of {{total}}',
							})}
							<ChevronDown className="size-4" />
						</span>
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent
					align="start"
					className="max-h-80 w-[var(--radix-dropdown-menu-trigger-width)] overflow-y-auto"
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
								className="h-8"
							/>
						</div>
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
			{chosen.length > 0 && (
				<div className="flex flex-wrap gap-1.5">
					{chosen.map((item) => (
						<Badge
							key={item.id}
							variant="secondary"
							className="h-6 gap-1 pr-1 pl-2.5"
							title={item.description}
						>
							{item.label}
							<button
								type="button"
								className="rounded-full p-0.5 text-muted-foreground outline-none hover:bg-background/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
								aria-label={t('bots.remove', { name: item.label, defaultValue: 'Remove {{name}}' })}
								onClick={() => onToggle([item.id], false)}
							>
								<X className="size-3" />
							</button>
						</Badge>
					))}
				</div>
			)}
		</div>
	);
}
