import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { APP_EVENTS } from '@/lib/events';

export function OpenRoute(): null {
	const navigate = useNavigate();
	useEffect(
		() =>
			window.win.onOpenRoute((route) =>
				route === 'activity' ? window.dispatchEvent(new Event(APP_EVENTS.openActivity)) : navigate(`/${route}`)
			),
		[navigate]
	);
	return null;
}
