import { AudioLines } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export function Talk({ disabled, onStart }: { readonly disabled?: boolean; readonly onStart: () => void }): React.JSX.Element {
	const { t } = useTranslation();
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
						onClick={onStart}
					>
						<AudioLines className="size-4" />
					</Button>
				}
			/>
			<TooltipContent>{label}</TooltipContent>
		</Tooltip>
	);
}
