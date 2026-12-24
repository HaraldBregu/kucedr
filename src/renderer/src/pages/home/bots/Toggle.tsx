import type { ComponentProps, ReactElement } from 'react';
import { Pause, Play } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

// The button that pauses a bot, or with a session only its terminal in that chat, or lets it go on.
export function PauseToggle({
	bot,
	session,
	paused = false,
	onError,
	...button
}: {
	readonly bot: string;
	readonly session?: string;
	readonly paused?: boolean;
	// Empty once it is pressed.
	readonly onError: (message: string) => void;
} & Pick<ComponentProps<typeof Button>, 'variant' | 'size' | 'className'>): ReactElement {
	const { t } = useTranslation();
	const Icon = paused ? Play : Pause;
	return (
		<Button
			type="button"
			{...button}
			aria-label={paused ? t('bots.resume', 'Resume') : t('bots.pause', 'Pause')}
			onClick={() => {
				onError('');
				void window.bots.pause(bot, !paused, session).catch((reason: unknown) => onError(reason instanceof Error ? reason.message : String(reason)));
			}}
		>
			<Icon className="fill-current" />
		</Button>
	);
}
