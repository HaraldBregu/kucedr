import React, { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLock } from '@/hooks/lock';
import { Screen } from './Screen';

export function LockGate({ children }: { readonly children: ReactNode }): React.JSX.Element {
	const { t } = useTranslation();
	const { state, failed } = useLock();

	if (state?.locked)
		return <Screen touchId={state.touchId && state.touchIdAvailable} hello={state.hello && state.helloAvailable} reset={state.resetAvailable} />;
	if (state || failed) return <>{children}</>;
	return <div className="h-screen bg-background" aria-label={t('common.loadingApp', 'Loading application')} />;
}
