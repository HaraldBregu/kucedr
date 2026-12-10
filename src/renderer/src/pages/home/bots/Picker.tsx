import type { ReactElement } from 'react';
import { Check, ChevronDown, X, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
}: {
	readonly label: string;
	readonly groups: readonly PickerGroup[];
	readonly selected: readonly string[];
	readonly onToggle: (ids: readonly string[], on: boolean) => void;
	readonly empty: string;
}): ReactElement {
	const { t } = useTranslation();
	const items = groups.flatMap((group) => group.items);
	const chosen = items.filter((item) => selected.includes(item.id));
	return (
		<div className="grid gap-2">
			<DropdownMenu>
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
					{groups.map((group, index) => {
						const ids = group.items.map((item) => item.id);
						const all = ids.every((id) => selected.includes(id));
						const Icon = group.icon;
						return (
							<div key={group.title}>
								{index > 0 && <DropdownMenuSeparator />}
								{groups.length > 1 ? (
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
										className={groups.length > 1 ? 'pl-8' : undefined}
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
