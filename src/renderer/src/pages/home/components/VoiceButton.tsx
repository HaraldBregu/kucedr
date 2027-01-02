import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Mic } from '@kucedr/icons';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import type { VoiceButtonMode } from '../hooks';

export function VoiceButton({
	onVoiceModeRequest,
	disabled,
	disabledReason,
	mode,
	className,
}: {
	readonly onVoiceModeRequest: () => void;
	readonly disabled?: boolean;
	readonly disabledReason?: string;
	readonly mode: VoiceButtonMode;
	readonly className?: string;
}): ReactElement {
	const { t } = useTranslation();
	const isDisabled = disabled || mode === 'disabled';
	const reason =
		mode === 'disabled' ? t('composer.dictation.choose', 'Choose a speech-to-text provider and model in Settings.') : disabledReason;

	const button = (
		<Button
			type="button"
			variant="ghost"
			size="icon"
			className={cn('size-9 rounded-full text-foreground hover:bg-accent [&_svg]:size-5', className)}
			aria-label={t('composer.dictation.dictate', 'Dictate')}
			aria-description={reason}
			disabled={isDisabled}
			onClick={onVoiceModeRequest}
		>
			<Mic />
		</Button>
	);

	return (
		<Tooltip>
			<TooltipTrigger
				key={isDisabled ? 'disabled' : 'enabled'}
				render={isDisabled ? <span className="inline-flex">{button}</span> : button}
			/>
			<TooltipContent side="top" className="flex-col items-start gap-1">
				<span>{t('composer.dictation.dictate', 'Dictate')}</span>
				{reason ? <span className="opacity-70">{reason}</span> : null}
			</TooltipContent>
		</Tooltip>
	);
}
