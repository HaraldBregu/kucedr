import type { CSSProperties, ReactElement } from 'react';
import { WindowControls } from '@/components/app/navigationbar/components/WindowControls';
import { useWindowState } from '@/components/app/navigationbar/hooks/useWindowState';
import { cn } from '@/lib/utils';

const NO_DRAG = { WebkitAppRegion: 'no-drag' } as CSSProperties;

// Windows and Linux have no native buttons on the browser's frameless window.
export function BrowserFrame({ className }: { readonly className?: string }): ReactElement {
	const { isMaximized } = useWindowState();
	return (
		<div className={cn('-mr-2 h-full shrink-0', className)} style={NO_DRAG}>
			<WindowControls isMaximized={isMaximized} />
		</div>
	);
}
