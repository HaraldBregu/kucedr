import React from 'react';
import { useTranslation } from 'react-i18next';

export function LandingStep(): React.JSX.Element {
	const { t } = useTranslation();
	return (
		<div className="flex min-h-full flex-col items-center justify-center py-10 text-center">
			<h1 className="text-balance text-3xl font-medium leading-snug tracking-tight text-foreground">
				{t('start.landing.titleTop')}
				<br />
				{t('start.landing.titleBottom')}
			</h1>
			<p className="mt-6 max-w-xl text-balance text-lg leading-[1.4] tracking-[-0.01em] text-muted-foreground">
				<span className="text-foreground">{t('start.landing.lead')}</span> {t('start.landing.body')}
			</p>
		</div>
	);
}
