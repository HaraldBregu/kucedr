import { useEffect, useState, type ReactElement } from 'react';
import { SquareTerminal } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { CodingHarnessInfo } from '@shared/coding_types';
import type { ChatProgram, TerminalProgram } from '@shared/terminal';
import { ProviderAvatar } from '@/components/provider-avatar';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

// The terminal button of a bot's chats: the user's own shell and the coding agents' programs installed here, each starting a new
// terminal chat on it.
export function Programs({ agents, onPick }: { readonly agents: readonly CodingHarnessInfo[]; readonly onPick: (program: ChatProgram) => void }): ReactElement {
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
			<DropdownMenuContent align="end" className="w-52" onCloseAutoFocus={(event) => document.activeElement !== document.body && event.preventDefault()}>
				<DropdownMenuItem onSelect={() => onPick('shell')}>
					<span className="flex size-5 shrink-0 items-center justify-center">
						<SquareTerminal aria-hidden="true" />
					</span>
					<span className="flex-1 truncate">{t('bots.typeTerminal', 'Terminal')}</span>
				</DropdownMenuItem>
				<DropdownMenuSeparator />
				<DropdownMenuLabel className="text-xs text-muted-foreground">{t('bots.typeHarness', 'Harness')}</DropdownMenuLabel>
				{programs.length === 0 && <DropdownMenuItem disabled>{t('bots.noPrograms', 'No coding agent is installed')}</DropdownMenuItem>}
				{programs.map((program) => {
					const agent = agents.find((item) => item.id === program);
					const name = agent?.name ?? program;
					return (
						<DropdownMenuItem key={program} onSelect={() => onPick(program)}>
							<ProviderAvatar providerId={program} name={name} iconLightUrl={agent?.icon} iconDarkUrl={agent?.iconDark ?? agent?.icon} className="size-5 p-0.5" />
							<span className="flex-1 truncate">{name}</span>
						</DropdownMenuItem>
					);
				})}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
