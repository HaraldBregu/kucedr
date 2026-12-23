import { useEffect, useState, type ReactElement } from 'react';
import { SquareTerminal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { CodingHarnessInfo } from '@shared/coding_types';
import type { TerminalProgram } from '@shared/terminal';
import { ProviderAvatar } from '@/components/provider-avatar';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

// The terminal button of a bot's chats: the coding agents' programs installed here, the bot's own first, each starting a new terminal chat on it.
export function Programs({ fallback, agents, onPick }: { readonly fallback: string; readonly agents: readonly CodingHarnessInfo[]; readonly onPick: (program: TerminalProgram) => void }): ReactElement {
	const { t } = useTranslation();
	const [programs, setPrograms] = useState<TerminalProgram[]>([]);

	useEffect(() => {
		let active = true;
		void window.terminalAPI
			.programs()
			.then((list) => active && setPrograms(list))
			.catch(() => undefined);
		return () => {
			active = false;
		};
	}, []);

	const label = t('bots.startTerminal', 'Start terminal');
	return (
		<DropdownMenu
			onOpenChange={(open) => {
				// Again on each open, so a coding agent installed since shows.
				if (open) void window.terminalAPI.programs().then(setPrograms).catch(() => undefined);
			}}
		>
			<DropdownMenuTrigger asChild>
				<Button type="button" variant="ghost" size="icon-sm" aria-label={label} title={label}>
					<SquareTerminal />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-52">
				{programs.length === 0 && <DropdownMenuItem disabled>{t('bots.noPrograms', 'No coding agent is installed')}</DropdownMenuItem>}
				{[...programs]
					.sort((a, b) => Number(b === fallback) - Number(a === fallback))
					.map((program) => {
						const agent = agents.find((item) => item.id === program);
						const name = agent?.name ?? program;
						return (
							<DropdownMenuItem key={program} onSelect={() => onPick(program)}>
								<ProviderAvatar providerId={program} name={name} iconLightUrl={agent?.icon} iconDarkUrl={agent?.iconDark ?? agent?.icon} className="size-5 p-0.5" />
								<span className="flex-1 truncate">{name}</span>
								{program === fallback && <span className="text-xs text-muted-foreground">{t('bots.defaultProgram', 'Default')}</span>}
							</DropdownMenuItem>
						);
					})}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
