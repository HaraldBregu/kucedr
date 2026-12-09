import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

export function OpenRoute(): null {
	const navigate = useNavigate();
	useEffect(
		() =>
			window.win.onOpenRoute((route) =>
				route === 'activity' ? window.dispatchEvent(new Event('kucedr:open-activity')) : navigate(`/${route}`)
			),
		[navigate]
	);
	return null;
}
