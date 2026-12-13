import type { ReactElement } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LogoView } from '@/components/app/base/logo-view';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

interface Agent {
	readonly id: string;
	readonly name?: string;
	readonly icon?: string;
	readonly iconDark?: string;
}

// Picks what answers as the bot: Kucedr's own agent, or one of the coding agents given.
export function BotHarness({
	agents,
	value,
	onChange,
}: {
	readonly agents: readonly Agent[];
	// The picked coding agent's id; unset is Kucedr's own agent.
	readonly value?: string;
	readonly onChange: (id?: string) => void;
}): ReactElement {
	const { t } = useTranslation();
	const label = t('bots.runsOn', 'Runs on');
	const mark = (agent?: Agent): ReactElement | null =>
		!agent ? (
			<LogoView className="size-4" />
		) : agent.icon ? (
			<span className="size-4 shrink-0">
				<img src={agent.icon} alt="" className="size-full object-contain dark:hidden" />
				<img src={agent.iconDark ?? agent.icon} alt="" className="hidden size-full object-contain dark:block" />
			</span>
		) : null;
	const name = (agent?: Agent): string => (agent ? (agent.name ?? agent.id) : 'Kucedr');
	const current = agents.find((agent) => agent.id === value);
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					type="button"
					variant="ghost"
					size="sm"
					className="h-8 shrink-0 gap-1.5 px-2 text-sm font-normal text-muted-foreground hover:text-foreground"
					aria-label={label}
				>
					{mark(current)}
					{name(current)}
					<ChevronRight className="size-4" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent
				align="end"
				className="w-56"
				// Escape closes only this menu, not the dialog around it.
				onKeyDown={(event) => {
					if (event.key === 'Escape') event.stopPropagation();
				}}
			>
				{[undefined, ...agents].map((agent) => (
					<DropdownMenuItem key={agent?.id ?? ''} onSelect={() => onChange(agent?.id)}>
						{mark(agent)}
						<span className="flex-1 truncate">{name(agent)}</span>
						{agent?.id === value && <Check />}
					</DropdownMenuItem>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
