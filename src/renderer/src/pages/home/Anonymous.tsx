import { useEffect, useState } from 'react';
import { HatGlasses } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { Toggle } from '@/components/ui/toggle';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { markAnonymous } from './draft/mark';

// Anonymous mode for this chat only: no memory, no history, and the chat is deleted on the next launch.
export function ChatAnonymous({ sessionId, empty }: { readonly sessionId: string; readonly empty: boolean }): React.JSX.Element | null {
	const { t } = useTranslation();
	const [enabled, setEnabled] = useState(false);
	useEffect(() => {
		let current = true;
		setEnabled(false);
		void window.app.getAnonymousMode(sessionId).then((value) => {
			markAnonymous(sessionId, value);
			if (current) setEnabled(value);
		});
		return () => {
			current = false;
		};
	}, [sessionId]);
	if (!empty && !enabled) return null;
	const label = enabled ? t('navigationBar.anonymous.on') : t('navigationBar.anonymous.off');

	return (
		<Tooltip>
			<TooltipTrigger
				render={
					<Toggle
						size="sm"
						className="rounded-full"
						aria-label={t('navigationBar.anonymous.title')}
						pressed={enabled}
						onPressedChange={(pressed) => {
							setEnabled(pressed);
							markAnonymous(sessionId, pressed);
							void window.app.setAnonymousMode(sessionId, pressed).catch(() => {
								setEnabled(!pressed);
								markAnonymous(sessionId, !pressed);
							});
						}}
					>
						<HatGlasses className="size-4" strokeWidth={1.8} />
					</Toggle>
				}
			/>
			<TooltipContent side="left">{label}</TooltipContent>
		</Tooltip>
	);
}
