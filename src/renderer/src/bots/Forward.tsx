import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { readPersistedChatSessionId } from '@/contexts/chat-session';
import { APP_EVENTS } from '@/lib/events';

// The bots window has no pages of its own: a page asked for here, by a slash command, opens in the main window.
export function Forward(): null {
	const location = useLocation();
	const navigate = useNavigate();
	useEffect(() => {
		if (location.pathname === '/') return;
		window.win.showRoute(location.pathname.slice(1));
		navigate('/', { replace: true });
	}, [location.pathname, navigate]);
	useEffect(() => {
		// ponytail: the browser pane lives in the main chat, so the command only brings that chat up
		const browser = (event: Event): void => {
			if (event instanceof CustomEvent && typeof event.detail === 'string')
				void window.browserPane.command({ command: 'new', chat: readPersistedChatSessionId(), url: event.detail }).catch(() => undefined);
			window.win.showRoute('home');
		};
		const link = (event: Event): void => {
			event.preventDefault();
			browser(event);
		};
		window.addEventListener(APP_EVENTS.showBrowser, browser);
		window.addEventListener(APP_EVENTS.openLink, link);
		return () => {
			window.removeEventListener(APP_EVENTS.showBrowser, browser);
			window.removeEventListener(APP_EVENTS.openLink, link);
		};
	}, []);
	return null;
}
