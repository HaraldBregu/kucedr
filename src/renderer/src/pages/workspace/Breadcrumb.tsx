import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePageContext } from '@/components/app/base/page/hooks/use-page-context';
import { ChevronRight, Folders } from '@kucedr/icons';
import type { WorkspaceTreeEntry } from '@shared/agent_types';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { WorkspaceBreadcrumbTree } from './BreadcrumbTree';

interface WorkspaceBreadcrumbProps {
	readonly entries: WorkspaceTreeEntry[];
	readonly onFileSelect: (file: WorkspaceTreeEntry) => void;
	readonly path: string;
}

export function WorkspaceBreadcrumb({ entries, onFileSelect, path }: WorkspaceBreadcrumbProps): React.JSX.Element {
	const { t } = useTranslation();
	const { state, isMobile } = usePageContext();
	const sidebarOpen = isMobile ? state.sidebarOpenMobile : state.sidebarOpen;
	const [openPath, setOpenPath] = useState<string | null>(null);
	const segments = path.split(/[\\/]/).filter(Boolean);
	const crumbs: { key: string; label: string; entries: WorkspaceTreeEntry[]; file: boolean }[] = [];
	let siblings = entries;
	for (const [index, label] of segments.entries()) {
		const current = siblings.find((entry) => entry.name === label);
		const file = index === segments.length - 1;
		crumbs.push({ key: segments.slice(0, index + 1).join('/'), label, entries: file ? siblings.filter((entry) => entry.type === 'file') : current?.children ?? [], file });
		siblings = current?.children ?? [];
	}
	return (
		<nav aria-label={t('workspaceEditor.filePath', 'File path')} className="flex min-w-0 flex-1 items-center text-xs [&_button:hover]:bg-transparent! [&_button:hover]:text-inherit!" title={path}>
			{(!sidebarOpen || path) && <DropdownMenu open={openPath === ''} onOpenChange={(open) => setOpenPath(open ? '' : null)}>
				<DropdownMenuTrigger asChild>
					<Button type="button" variant="ghost" size="sm" className="h-7 shrink-0 gap-2 px-1 aria-expanded:bg-transparent!" aria-label={t('workspaceEditor.browseRoot', 'Browse workspace root')}>
						<Folders aria-hidden="true" className="size-4" />
						{!sidebarOpen && <span className="max-md:hidden">{t('settings.workspace.title', 'Workspace')}</span>}
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="start" className="max-h-80 min-w-64 overflow-y-auto p-0">
					<WorkspaceBreadcrumbTree entries={entries} selectedPath={path} onFileSelect={(entry) => { setOpenPath(null); onFileSelect(entry); }} />
				</DropdownMenuContent>
			</DropdownMenu>}
			{crumbs.map((crumb) => (
				<span key={crumb.key} className={crumb.file ? 'flex min-w-0 items-center' : 'flex min-w-10 shrink-[1000] items-center'}>
					<ChevronRight aria-hidden="true" className="mx-0.5 size-3 shrink-0 text-muted-foreground" />
					<DropdownMenu open={openPath === crumb.key} onOpenChange={(open) => setOpenPath(open ? crumb.key : null)}>
						<DropdownMenuTrigger asChild>
							<Button type="button" variant="ghost" size="sm" className={crumb.file ? 'h-6 min-w-0 shrink justify-start px-1.5 text-left text-xs font-medium aria-expanded:bg-transparent!' : 'h-6 max-w-32 min-w-0 shrink truncate px-1.5 text-xs font-medium aria-expanded:bg-transparent!'} aria-label={t('workspaceEditor.browse', { name: crumb.label, defaultValue: 'Browse {{name}}' })}>
								<span className="truncate">{crumb.label}</span>
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="start" className="max-h-80 min-w-56 overflow-y-auto p-0">
							<WorkspaceBreadcrumbTree entries={crumb.entries} selectedPath={path} onFileSelect={(entry) => { setOpenPath(null); onFileSelect(entry); }} />
						</DropdownMenuContent>
					</DropdownMenu>
				</span>
			))}
		</nav>
	);
}
