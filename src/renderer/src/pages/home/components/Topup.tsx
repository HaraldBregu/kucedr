import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Coins } from '@kucedr/icons';
import { Button } from '@/components/ui/button';

export function Topup(): ReactElement {
	const { t } = useTranslation();
	const navigate = useNavigate();
	return (
		<Button type="button" size="sm" className="mt-1 self-start" onClick={() => navigate('/settings/account')}>
			<Coins aria-hidden="true" />
			{t('chat.buyCredits', 'Buy credits')}
		</Button>
	);
}
