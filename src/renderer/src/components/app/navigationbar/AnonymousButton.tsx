import { useEffect, useState } from 'react';
import { HatGlasses } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Toggle } from '@/components/ui/toggle';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export function AnonymousButton(): React.JSX.Element {
	const { t } = useTranslation();
	const [enabled, setEnabled] = useState(false);
	useEffect(() => {
		void window.app.getAnonymousMode().then(setEnabled);
		return window.app.onAnonymousModeChanged(setEnabled);
	}, []);
	const label = enabled ? t('navigationBar.anonymous.on') : t('navigationBar.anonymous.off');

	return (
		<Tooltip>
			<TooltipTrigger
				render={
					<Toggle
						pressed={enabled}
						onPressedChange={(pressed) => {
							setEnabled(pressed);
							void window.app.setAnonymousMode(pressed).catch(() => setEnabled(!pressed));
						}}
						className="size-8 min-w-8 rounded-full px-0"
						aria-label={t('navigationBar.anonymous.title')}
					>
						<HatGlasses strokeWidth={1.8} />
					</Toggle>
				}
			/>
			<TooltipContent side="bottom">{label}</TooltipContent>
		</Tooltip>
	);
}
