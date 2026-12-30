import { AudioLines } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useChatSession } from '@/contexts/chat-session';

export function Talk({ disabled }: { readonly disabled?: boolean }): React.JSX.Element {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { pathname } = useLocation();
	const { sessionId } = useChatSession();
	const label = t('settings.tabs.voice');

	return (
		<Tooltip>
			<TooltipTrigger
				render={
					<Button
						type="button"
						variant="ghost"
						size="icon"
						className="size-8 rounded-full text-foreground"
						disabled={disabled}
						aria-label={label}
						onClick={() => navigate(pathname, { state: { voice: sessionId } })}
					>
						<AudioLines className="size-4" />
					</Button>
				}
			/>
			<TooltipContent>{label}</TooltipContent>
		</Tooltip>
	);
}
