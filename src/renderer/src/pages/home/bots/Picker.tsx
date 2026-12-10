import type { ReactElement } from 'react';
import { Check, ChevronDown, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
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
	readonly items: readonly { readonly id: string; readonly label: string; readonly description?: string }[];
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
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button type="button" variant="outline" className="h-auto min-h-9 w-full justify-between gap-2 px-3 py-1.5 font-normal" aria-label={label}>
					<span className="min-w-0 truncate text-left">
						{chosen.length === 0
							? <span className="text-muted-foreground">{empty}</span>
							: chosen.map((item) => item.label).join(', ')}
					</span>
					<span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
						{t('bots.selected', { count: chosen.length, total: items.length, defaultValue: '{{count}} of {{total}}' })}
						<ChevronDown className="size-4" />
					</span>
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start" className="max-h-80 w-(--anchor-width) overflow-y-auto">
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
								<DropdownMenuLabel className="text-xs text-muted-foreground">{group.title}</DropdownMenuLabel>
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
	);
}
