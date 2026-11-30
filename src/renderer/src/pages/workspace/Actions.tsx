import { CaseSensitive, Copy, Download, MoreHorizontal, MoveHorizontal, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { html } from '@/lib/html';

interface WorkspaceViewActionsProps {
	readonly wide: boolean;
	readonly onWideChange: (wide: boolean) => void;
	readonly onFind: () => void;
	readonly name: string;
	readonly content: string;
	readonly markdown: boolean;
	readonly toolbar: boolean;
	readonly onToolbarChange?: (toolbar: boolean) => void;
}

export function WorkspaceViewActions({ wide, onWideChange, onFind, name, content, markdown, toolbar, onToolbarChange }: WorkspaceViewActionsProps): React.JSX.Element {
	const base = name.replace(/\.[^.]+$/, '') || 'document';
	return (
		<div className="ml-auto flex items-center gap-0.5">
			{onToolbarChange ? <Tooltip>
				<TooltipTrigger render={
					<Button type="button" variant="ghost" size="icon-sm" aria-label="Toolbar" aria-pressed={toolbar} className={toolbar ? 'bg-muted text-foreground' : 'text-muted-foreground'} onMouseDown={(event) => event.preventDefault()} onClick={() => onToolbarChange(!toolbar)}>
						<CaseSensitive />
					</Button>
				} />
				<TooltipContent side="bottom">Toolbar</TooltipContent>
			</Tooltip> : null}
			<Tooltip>
				<TooltipTrigger render={
					<Button type="button" variant="ghost" size="icon-sm" aria-label="Find in file" className="text-muted-foreground" onMouseDown={(event) => event.preventDefault()} onClick={onFind}>
						<Search />
					</Button>
				} />
				<TooltipContent side="bottom">Find in file</TooltipContent>
			</Tooltip>
			{markdown ? <Tooltip>
				<TooltipTrigger render={
					<Button type="button" variant="ghost" size="icon-sm" aria-label="Full width" aria-pressed={wide} className={wide ? 'bg-muted text-foreground' : 'text-muted-foreground'} onMouseDown={(event) => event.preventDefault()} onClick={() => onWideChange(!wide)}>
						<MoveHorizontal />
					</Button>
				} />
				<TooltipContent side="bottom">Full width</TooltipContent>
			</Tooltip> : null}
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button type="button" variant="ghost" size="icon-sm" aria-label="More actions" className="text-muted-foreground" onMouseDown={(event) => event.preventDefault()}>
						<MoreHorizontal />
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end">
					<DropdownMenuItem onSelect={() => void navigator.clipboard.writeText(content)}><Copy />Copy</DropdownMenuItem>
					{markdown ? <DropdownMenuItem onSelect={() => {
						const rich = html(base, content);
						void navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([rich], { type: 'text/html' }), 'text/plain': new Blob([content], { type: 'text/plain' }) })]);
					}}><Copy />Copy as formatted text</DropdownMenuItem> : null}
					{markdown ? <>
						<DropdownMenuSeparator />
						<DropdownMenuItem onSelect={() => void window.app.exportDocument(base, 'md', content)}><Download />Export as Markdown</DropdownMenuItem>
						<DropdownMenuItem onSelect={() => void window.app.exportDocument(base, 'html', html(base, content))}><Download />Export as formatted text (HTML)</DropdownMenuItem>
						<DropdownMenuItem onSelect={() => void window.app.exportDocument(base, 'pdf', html(base, content))}><Download />Export as PDF</DropdownMenuItem>
					</> : null}
				</DropdownMenuContent>
			</DropdownMenu>
		</div>
	);
}
