import { useEffect, useRef, type ReactElement } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useZoom } from '@/hooks/zoom';
import { BrowserPane } from './Pane';
import { useBrowserTabs } from './state';

// The browser in a window of its own. A settings page asked for here opens in the main window; closing this
// window, or its last tab, puts the browser back beside the chat.
export function BrowserWindow(): ReactElement {
	const browser = useBrowserTabs();
	const { pathname } = useLocation();
	const navigate = useNavigate();
	const had = useRef(false);
	useZoom();
	useEffect(() => {
		if (pathname === '/') return;
		window.win.showRoute(pathname.slice(1));
		navigate('/', { replace: true });
	}, [pathname, navigate]);
	useEffect(() => {
		if (browser.tabs.length) had.current = true;
		else if (had.current) window.win.close();
	}, [browser.tabs.length]);
	return (
		<div className="app-translucent-window h-screen overflow-clip text-foreground">
			{browser.tabs.length ? <BrowserPane {...browser} detached onClose={() => window.win.close()} /> : null}
		</div>
	);
}
