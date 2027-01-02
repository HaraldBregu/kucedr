import React, { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { useOnboarding } from '@/contexts/useOnboarding';
import { usePrivacy } from '@/hooks/privacy';

export function StartupGate({ children }: { readonly children: ReactNode }): React.JSX.Element {
	const { t } = useTranslation();
	const { phase } = useOnboarding();
	const location = useLocation();
	const { state: privacy } = usePrivacy();
	const startWindow = location.pathname === '/start';
	const privacyOpen =
		location.pathname === '/settings/privacy' &&
		Boolean(privacy && (privacy.status !== 'off' || privacy.restartRequired));
	const target = privacyOpen || phase === 'checking' ? null : phase === 'ready' ? 'main' : 'start';

	useEffect(() => {
		if (target === 'main' && startWindow) window.win.openMain();
		if (target === 'start') window.win.openStart();
	}, [target, startWindow]);

	if (!privacyOpen && target !== (startWindow ? 'start' : 'main')) {
		return <div className="h-screen bg-background" aria-label={t('common.loadingApp', 'Loading application')} />;
	}

	return <>{children}</>;
}
