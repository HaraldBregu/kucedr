import type { ReactElement } from 'react';
import { Check, Mic, X } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { getShortcutLabel } from '@shared/app_types';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { platform } from '@/lib/platform';
import { cn } from '@/lib/utils';
import type { useDictate } from './useDictate';

// The strip under a terminal that dictates into it: the microphone, and while it listens how long, with what drops or writes it.
export function Dictate({ speech }: { readonly speech: ReturnType<typeof useDictate> }): ReactElement {
	const { t } = useTranslation();
	const { mode, listening, busy, elapsedMs, error, cancel, confirm, toggle } = speech;
	const seconds = Math.floor(elapsedMs / 1000);
	const status = listening
		? `${mode === 'record' ? t('composer.dictation.recording', 'Recording') : t('voice.status.listening', 'Listening')} ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
		: busy
			? t('settings.modelServices.testTranscribeTranscribing', 'Transcribing…')
			: error;
	const label = t('composer.dictation.dictate', 'Dictate');
	const reason = mode === 'disabled' ? t('composer.dictation.choose', 'Choose a speech-to-text provider and model in Settings.') : undefined;
	const actions: readonly { readonly label: string; readonly icon: ReactElement; readonly off?: boolean; readonly run: () => void }[] = listening
		? [
				{ label: t('composer.cancelDictation', 'Cancel dictation'), icon: <X />, run: () => void cancel() },
				{ label: t('composer.confirmDictation', 'Confirm dictation'), icon: <Check />, run: () => void confirm() },
			]
		: [{ label, icon: <Mic />, off: busy || mode === 'disabled', run: toggle }];
	return (
		<div className="flex h-7 shrink-0 items-center gap-1 border-t pr-1 pl-3 text-xs text-muted-foreground">
			<span role={!listening && !busy && error ? 'alert' : 'status'} className={cn('min-w-0 flex-1 truncate tabular-nums', !listening && !busy && error && 'text-destructive')}>
				{status}
			</span>
			{actions.map(({ label: name, icon, off, run }) => {
				const button = (
					<Button type="button" variant="ghost" size="icon-xs" aria-label={name} disabled={off} className="size-5 text-muted-foreground" onMouseDown={(event) => event.preventDefault()} onClick={run}>
						{icon}
					</Button>
				);
				return (
					<Tooltip key={name}>
						<TooltipTrigger render={off ? <span className="inline-flex">{button}</span> : button} />
						<TooltipContent side="top" className="flex-col items-start gap-1">
							<span>{name === label || name === t('composer.confirmDictation', 'Confirm dictation') ? `${name} (${getShortcutLabel('terminalDictate', platform)})` : name}</span>
							{reason ? <span className="opacity-70">{reason}</span> : null}
						</TooltipContent>
					</Tooltip>
				);
			})}
		</div>
	);
}
