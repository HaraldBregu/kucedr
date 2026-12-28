import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { App } from '@shared/installed_app_types';
import type { OpenExtension } from '@/pages/home/components/ExtensionPage';
import { isChatPath } from '@/lib/chat-path';
import { APP_EVENTS } from '@/lib/events';

/** Opens an app in its manifest mode (extension by default). */
export function useOpenApp(): (app: App) => Promise<void> {
	const navigate = useNavigate();
	const location = useLocation();
	return useCallback(
		async (app) => {
			if (app.mode === 'window') {
				return window.apps.open(app.id);
			}
			const detail: OpenExtension = {
				id: app.id,
				title: app.title,
				entry: app.metadata.entry,
				icon: app.imageUrl,
			};
			if (isChatPath(location.pathname)) {
				window.dispatchEvent(new CustomEvent<OpenExtension>(APP_EVENTS.openExtension, { detail }));
				return;
			}
			navigate('/home', { state: { openExtension: detail } });
		},
		[location.pathname, navigate]
	);
}
