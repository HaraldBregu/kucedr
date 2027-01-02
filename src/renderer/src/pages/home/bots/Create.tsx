import { useState, type ReactElement } from 'react';
import { Cpu, Plus } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { ProviderAvatar } from '@/components/provider-avatar';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useAgents } from './agents';

// The + of a bot's chats: what answers in the new chat, the bot's model or one of the coding agents signed in. With none signed in
// it starts a chat on the model at once.
export function CreateChat({ onStart }: { readonly onStart: (harness?: string) => void }): ReactElement {
	const { t } = useTranslation();
	const [asked, setAsked] = useState(0);
	const { agents, loading } = useAgents(true, asked ? undefined : '', asked);
	const ready = agents.filter((agent) => agent.models.length > 0);
	const label = t('navigationBar.newChat', 'New chat');

	if (ready.length === 0)
		return (
			<Button type="button" variant="ghost" size="icon-sm" aria-label={label} title={label} onClick={() => onStart()}>
				<Plus />
			</Button>
		);
	return (
		<DropdownMenu
			onOpenChange={(open) => {
				// Again on each open, so a coding agent signed in to since shows.
				if (open) setAsked((count) => (count && loading ? count : count + 1));
			}}
		>
			<DropdownMenuTrigger asChild>
				<Button type="button" variant="ghost" size="icon-sm" aria-label={label} title={label}>
					<Plus />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-52">
				<DropdownMenuItem onSelect={() => onStart()}>
					<span className="flex size-5 shrink-0 items-center justify-center">
						<Cpu aria-hidden="true" />
					</span>
					<span className="flex-1 truncate">{t('bots.typeModel', 'Model')}</span>
				</DropdownMenuItem>
				<DropdownMenuSeparator />
				<DropdownMenuLabel className="text-xs text-muted-foreground">{t('bots.typeHarness', 'Harness')}</DropdownMenuLabel>
				{ready.map((agent) => (
					<DropdownMenuItem key={agent.id} onSelect={() => onStart(agent.id)}>
						<ProviderAvatar providerId={agent.id} name={agent.name} iconLightUrl={agent.icon} iconDarkUrl={agent.iconDark ?? agent.icon} className="size-5 p-0.5" />
						<span className="flex-1 truncate">{agent.name}</span>
					</DropdownMenuItem>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
