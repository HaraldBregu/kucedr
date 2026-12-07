import { useEffect, useState } from 'react';
import { HatGlasses } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

// Anonymous mode for this chat only: no memory, no history, and the chat is deleted on the next launch.
export function ChatAnonymous({ sessionId }: { readonly sessionId: string }): React.JSX.Element {
	const { t } = useTranslation();
	const [enabled, setEnabled] = useState(false);
	useEffect(() => {
		let current = true;
		setEnabled(false);
		void window.app.getAnonymousMode(sessionId).then((value) => current && setEnabled(value));
		return () => {
			current = false;
		};
	}, [sessionId]);
	const label = enabled ? t('navigationBar.anonymous.on') : t('navigationBar.anonymous.off');

	return (
		<Tooltip>
			<TooltipTrigger
				render={
					<Button
						type="button"
						variant={enabled ? 'secondary' : 'ghost'}
						size="icon"
						className="rounded-full"
						aria-label={t('navigationBar.anonymous.title')}
						aria-pressed={enabled}
						onClick={() => {
							setEnabled(!enabled);
							void window.app.setAnonymousMode(sessionId, !enabled).catch(() => setEnabled(enabled));
						}}
					>
						<HatGlasses className="size-4" strokeWidth={1.8} />
					</Button>
				}
			/>
			<TooltipContent side="left">{label}</TooltipContent>
		</Tooltip>
	);
}
