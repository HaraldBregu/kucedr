import { useState, type ReactElement } from 'react';
import { AppWindow, Check, ChevronsUpDown, FolderPlus, Pencil } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';
import { useSpaces } from '@/spaces/context';
import { Create } from '@/spaces/Create';
import { DEFAULT_WORKSPACE } from '@shared/workspaces_types';
import { Space } from './Space';
import { SpaceEdit } from './SpaceEdit';

export function Spaces({ className }: { readonly className?: string } = {}): ReactElement | null {
	const { t } = useTranslation();
	const { current, workspaces, select } = useSpaces();
	const [editing, setEditing] = useState(false);
	const [creating, setCreating] = useState<string>();
	const [error, setError] = useState('');
	const shown = workspaces.find((workspace) => workspace.id === current);
	if (!shown) return null;
	const attempt = (action: Promise<unknown>): void => {
		setError('');
		void action.catch((reason: unknown) =>
			setError(reason instanceof Error ? reason.message : String(reason))
		);
	};
	return (
		<SidebarMenuItem className={cn(shown.shape === 'none' && 'group-data-[collapsible=icon]:hidden')}>
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<SidebarMenuButton
						type="button"
						size="lg"
						tooltip={shown.id === DEFAULT_WORKSPACE ? t('spaces.personal') : shown.name}
						className={cn('h-9 px-2.5 py-1.5 text-sm group-data-[collapsible=icon]:justify-center data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground', className)}
						aria-label={t('spaces.switch')}
					>
						<Space workspace={shown} large showAvatarLabel={false} />
						<ChevronsUpDown className="size-4.5 shrink-0 text-muted-foreground group-data-[collapsible=icon]:hidden" />
					</SidebarMenuButton>
				</DropdownMenuTrigger>
				<DropdownMenuContent
					className="w-(--radix-dropdown-menu-trigger-width) min-w-56"
					align="start"
					side="right"
					sideOffset={4}
				>
					{workspaces.map((workspace) => (
						<DropdownMenuItem
							key={workspace.id}
							onSelect={() => {
								if (workspace.id !== current) attempt(select(workspace.id));
							}}
						>
							<Space workspace={workspace} />
							{workspace.id === current && <Check />}
						</DropdownMenuItem>
					))}
					<DropdownMenuSeparator />
					<DropdownMenuItem
						onSelect={() => attempt(window.workspaces.pick().then((folder) => setCreating(folder ?? undefined)))}
					>
						<FolderPlus />
						{t('spaces.create')}
					</DropdownMenuItem>
					{current !== DEFAULT_WORKSPACE && (
						<DropdownMenuItem onSelect={() => setEditing(true)}>
							<Pencil />
							{t('spaces.edit')}
						</DropdownMenuItem>
					)}
					<DropdownMenuSub>
						<DropdownMenuSubTrigger>
							<AppWindow />
							{t('spaces.openWindow')}
						</DropdownMenuSubTrigger>
						<DropdownMenuSubContent className="min-w-48">
							{workspaces.map((workspace) => (
								<DropdownMenuItem
									key={workspace.id}
									onSelect={() => attempt(window.workspaces.openWindow(workspace.id))}
								>
									<Space workspace={workspace} />
								</DropdownMenuItem>
							))}
						</DropdownMenuSubContent>
					</DropdownMenuSub>
				</DropdownMenuContent>
			</DropdownMenu>
			{error && (
				<p role="alert" className="px-2.5 py-1 text-xs text-destructive">
					{error}
				</p>
			)}
			{editing && <SpaceEdit workspace={shown} onClose={() => setEditing(false)} />}
			{creating && (
				<Create
					folder={creating}
					onClose={(created) => {
						setCreating(undefined);
						if (created) attempt(select(created.id));
					}}
				/>
			)}
		</SidebarMenuItem>
	);
}
