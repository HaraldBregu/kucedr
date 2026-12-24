import React from 'react';
import { useTranslation } from 'react-i18next';

export function LogoView({
	className = 'size-20',
}: {
	readonly className?: string;
}): React.JSX.Element {
	const { t } = useTranslation();
	return (
		<span
			role="img"
			aria-label={t('start.brand.logo', 'Kucedr logo')}
			className={`app-logo inline-block shrink-0 bg-[#087f5b] dark:bg-[#b7f34d] ${className}`}
		/>
	);
}
