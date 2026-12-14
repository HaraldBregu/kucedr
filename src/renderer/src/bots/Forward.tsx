import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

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
		const browser = (): void => window.win.showRoute('home');
		window.addEventListener('kucedr:show-browser', browser);
		return () => window.removeEventListener('kucedr:show-browser', browser);
	}, []);
	return null;
}
