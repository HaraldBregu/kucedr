import { useTranslation } from 'react-i18next';
import { CaseSensitive, Copy, Download, MoreHorizontal, MoveHorizontal, Search } from '@kucedr/icons';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { html } from '@/lib/html';
import { inlineImages } from './Inline';

interface WorkspaceViewActionsProps {
	readonly wide: boolean;
	readonly onWideChange: (wide: boolean) => void;
	readonly onFind: () => void;
	readonly name: string;
	readonly path: string;
	readonly content: string;
	readonly markdown: boolean;
	readonly toolbar: boolean;
	readonly onToolbarChange?: (toolbar: boolean) => void;
	readonly onError: (message: string) => void;
}

export function WorkspaceViewActions({ wide, onWideChange, onFind, name, path, content, markdown, toolbar, onToolbarChange, onError }: WorkspaceViewActionsProps): React.JSX.Element {
	const { t } = useTranslation();
	const base = name.replace(/\.[^.]+$/, '') || 'document';
	const save = (format: 'md' | 'html' | 'pdf'): void => {
		void (format === 'md' ? Promise.resolve(content) : inlineImages(path, content).then((inlined) => html(base, inlined)))
			.then((document) => window.app.exportDocument(base, format, document))
			.catch((cause: unknown) => onError(t('workspaceSidebar.exportError', { reason: cause instanceof Error ? cause.message : String(cause), defaultValue: 'Unable to export the file. {{reason}}' })));
	};
	return (
		<div className="ml-auto flex items-center gap-0.5">
			{onToolbarChange ? <Tooltip>
				<TooltipTrigger render={
					<Button type="button" variant="ghost" size="icon-sm" aria-label={t('workspaceSidebar.toolbar', 'Toolbar')} aria-pressed={toolbar} className={toolbar ? 'bg-muted text-foreground' : 'text-muted-foreground'} onMouseDown={(event) => event.preventDefault()} onClick={() => onToolbarChange(!toolbar)}>
						<CaseSensitive />
					</Button>
				} />
				<TooltipContent side="bottom">{t('workspaceSidebar.toolbar', 'Toolbar')}</TooltipContent>
			</Tooltip> : null}
			<Tooltip>
				<TooltipTrigger render={
					<Button type="button" variant="ghost" size="icon-sm" aria-label={t('workspaceSidebar.findInFile', 'Find in file')} className="text-muted-foreground" onMouseDown={(event) => event.preventDefault()} onClick={onFind}>
						<Search />
					</Button>
				} />
				<TooltipContent side="bottom">{t('workspaceSidebar.findInFile', 'Find in file')}</TooltipContent>
			</Tooltip>
			{markdown ? <Tooltip>
				<TooltipTrigger render={
					<Button type="button" variant="ghost" size="icon-sm" aria-label={t('workspaceSidebar.fullWidth', 'Full width')} aria-pressed={wide} className={wide ? 'bg-muted text-foreground' : 'text-muted-foreground'} onMouseDown={(event) => event.preventDefault()} onClick={() => onWideChange(!wide)}>
						<MoveHorizontal />
					</Button>
				} />
				<TooltipContent side="bottom">{t('workspaceSidebar.fullWidth', 'Full width')}</TooltipContent>
			</Tooltip> : null}
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button type="button" variant="ghost" size="icon-sm" aria-label={t('workspaceSidebar.moreActions', 'More actions')} className="text-muted-foreground" onMouseDown={(event) => event.preventDefault()}>
						<MoreHorizontal />
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end">
					<DropdownMenuItem onSelect={() => void navigator.clipboard.writeText(content)}><Copy />{t('workspaceSidebar.copy', 'Copy')}</DropdownMenuItem>
					{markdown ? <DropdownMenuItem onSelect={() => {
						const rich = html(base, content);
						void navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([rich], { type: 'text/html' }), 'text/plain': new Blob([content], { type: 'text/plain' }) })]);
					}}><Copy />{t('workspaceSidebar.copyFormatted', 'Copy as formatted text')}</DropdownMenuItem> : null}
					{markdown ? <>
						<DropdownMenuSeparator />
						<DropdownMenuItem onSelect={() => save('md')}><Download />{t('workspaceSidebar.exportMarkdown', 'Export as Markdown')}</DropdownMenuItem>
						<DropdownMenuItem onSelect={() => save('html')}><Download />{t('workspaceSidebar.exportHtml', 'Export as formatted text (HTML)')}</DropdownMenuItem>
						<DropdownMenuItem onSelect={() => save('pdf')}><Download />{t('workspaceSidebar.exportPdf', 'Export as PDF')}</DropdownMenuItem>
					</> : null}
				</DropdownMenuContent>
			</DropdownMenu>
		</div>
	);
}
