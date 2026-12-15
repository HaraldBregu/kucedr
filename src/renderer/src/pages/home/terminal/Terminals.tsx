import { useState, type ReactElement } from 'react';
import { Plus, X } from 'lucide-react';
import { terminalPrograms, type TerminalProgram } from '@shared/terminal';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Terminal } from './Terminal';

const NAMES: Record<TerminalProgram, string> = { claude: 'Claude Code', codex: 'Codex', pi: 'Pi', cline: 'Cline' };

interface Tab {
	readonly key: string;
	readonly program?: TerminalProgram;
}

// A harness bot's chat as terminals: the first runs the bot's coding agent, more open from the + menu.
export function Terminals({ harness, cwd }: { readonly harness: string; readonly cwd?: string }): ReactElement {
	const first = terminalPrograms.find((name) => name === harness);
	const [tabs, setTabs] = useState<Tab[]>([{ key: 'first', program: first }]);
	const [active, setActive] = useState('first');

	const open = (program?: TerminalProgram): void => {
		const key = crypto.randomUUID();
		setTabs((current) => [...current, { key, program }]);
		setActive(key);
	};
	const close = (key: string): void => {
		setTabs((current) => current.filter((tab) => tab.key !== key));
		if (active === key) setActive('first');
	};

	return (
		<Tabs value={active} onValueChange={(value) => setActive(String(value))} className="min-h-0 flex-1 gap-0 pt-12">
			<div className="flex items-center gap-1 border-b px-3 pb-1">
				<TabsList variant="line">
					{tabs.map((tab) => (
						<TabsTrigger key={tab.key} value={tab.key} className="group/tab">
							{tab.program ? NAMES[tab.program] : 'Shell'}
							{tab.key !== 'first' && (
								<span
									role="button"
									tabIndex={-1}
									aria-label="Close terminal"
									className="rounded-sm opacity-60 hover:opacity-100"
									onClick={(event) => {
										event.stopPropagation();
										close(tab.key);
									}}
								>
									<X className="size-3" />
								</span>
							)}
						</TabsTrigger>
					))}
				</TabsList>
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button type="button" variant="ghost" size="icon-sm" aria-label="New terminal">
							<Plus />
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="start" className="w-44" onCloseAutoFocus={(event) => event.preventDefault()}>
						{terminalPrograms.map((program) => (
							<DropdownMenuItem key={program} onSelect={() => open(program)}>
								{NAMES[program]}
							</DropdownMenuItem>
						))}
						<DropdownMenuItem onSelect={() => open()}>Shell</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
			</div>
			{tabs.map((tab) => (
				<TabsContent key={tab.key} value={tab.key} keepMounted className="flex min-h-0 flex-col data-[hidden]:hidden">
					<Terminal program={tab.program} cwd={cwd} />
				</TabsContent>
			))}
		</Tabs>
	);
}
