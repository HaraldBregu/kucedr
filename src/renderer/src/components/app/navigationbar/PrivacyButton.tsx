import { ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Toggle } from '@/components/ui/toggle';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { usePrivacy } from '@/hooks/privacy';

export function PrivacyButton(): React.JSX.Element | null {
	const { t } = useTranslation();
	const { state, setState } = usePrivacy();
	if (!state) return null;
	const label = state.enabled ? t('navigationBar.privacy.on') : t('navigationBar.privacy.off');

	return (
		<Tooltip>
			<TooltipTrigger
				render={
					<Toggle
						pressed={state.enabled}
						onPressedChange={(pressed) => {
							setState({ ...state, enabled: pressed });
							void window.app.setPrivacy(pressed).then(setState, () => setState(state));
						}}
						className="size-8 min-w-8 rounded-full px-0"
						aria-label={t('navigationBar.privacy.title')}
					>
						<ShieldCheck strokeWidth={1.8} />
					</Toggle>
				}
			/>
			<TooltipContent side="bottom">{label}</TooltipContent>
		</Tooltip>
	);
}
