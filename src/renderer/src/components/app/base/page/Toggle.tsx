import type { CSSProperties, ReactElement, ReactNode } from 'react';
import { ChevronLeft, ChevronRight, PanelLeft, Search } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useCommandMenu } from '@/contexts/command-menu';
import { usePageContext } from './hooks/use-page-context';

export function Toggle({ showTitle = false, middleContent }: { showTitle?: boolean; middleContent?: ReactNode }): ReactElement {
	const { state, isMobile, toggleSidebar } = usePageContext();
	const navigate = useNavigate();
	const { open: openCommandMenu } = useCommandMenu();
	const navigationHistory = <>
		<Button type="button" variant="ghost" size="icon" aria-label="Go back" title="Go back"
			onClick={() => navigate(-1)}
			className="size-8 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
			style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}>
			<ChevronLeft className="size-4" strokeWidth={1.8} />
		</Button>
		<Button type="button" variant="ghost" size="icon" aria-label="Go forward" title="Go forward"
			onClick={() => navigate(1)}
			className="size-8 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
			style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}>
			<ChevronRight className="size-4" strokeWidth={1.8} />
		</Button>
	</>;
	return (
		<div className={`flex items-center ${middleContent ? 'gap-2' : '-space-x-2'} ${showTitle ? 'w-full' : ''}`}>
		<div className={`${showTitle || middleContent ? '' : 'mr-2'} flex items-center gap-0.5`}>
		<Button type="button" variant="ghost" size="icon" data-slot="split-pane-toggle"
			aria-label="Toggle Sidebar" aria-controls="split-pane-sidebar"
			aria-expanded={isMobile ? state.sidebarOpenMobile : state.sidebarOpen}
			title="Toggle Sidebar" onClick={toggleSidebar}
			className={`size-8 shrink-0 rounded-full text-muted-foreground hover:text-foreground aria-expanded:bg-transparent aria-expanded:text-muted-foreground aria-expanded:hover:bg-muted aria-expanded:hover:text-foreground dark:aria-expanded:hover:bg-muted/50`}
			style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}>
			<PanelLeft className="size-4" strokeWidth={1.8} />
		</Button>
		<Button type="button" variant="ghost" size="icon" aria-label="Search" title="Search"
			onClick={openCommandMenu}
			className="size-8 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
			style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}>
			<Search className="size-4" strokeWidth={1.8} />
		</Button>
		</div>
		{showTitle && <span className="min-w-0 flex-1" />}
		{middleContent}
		{middleContent ? <div className="flex items-center -space-x-2">{navigationHistory}</div> : navigationHistory}
		</div>
	);
}
