import type { ReactElement } from 'react';
import { Mic, Square, X } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { getShortcutLabel } from '@shared/app_types';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { platform } from '@/lib/platform';
import { cn } from '@/lib/utils';
import type { useDictate } from './useDictate';

// What dictates into a terminal, over its bottom corner: a button that starts it and, while it listens, stops it and writes what
// was said, with how long it listens and what drops it. hover: it shows only with the pointer over its pane, as one of several
// has it, or while it is at work or has something to say.
export function Dictate({ speech, hover }: { readonly speech: ReturnType<typeof useDictate>; readonly hover: boolean }): ReactElement {
	const { t } = useTranslation();
	const { mode, listening, busy, elapsedMs, error, cancel, toggle } = speech;
	const seconds = Math.floor(elapsedMs / 1000);
	const failed = !listening && !busy && Boolean(error);
	const status = listening
		? `${mode === 'record' ? t('composer.dictation.recording', 'Recording') : t('voice.status.listening', 'Listening')} ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
		: busy
			? t('settings.modelServices.testTranscribeTranscribing', 'Transcribing…')
			: error;
	const off = busy || mode === 'disabled';
	const label = listening ? t('composer.confirmDictation', 'Confirm dictation') : t('composer.dictation.dictate', 'Dictate');
	const button = (
		<Button type="button" variant={listening ? 'default' : 'outline'} size="xs" disabled={off} aria-pressed={listening} onMouseDown={(event) => event.preventDefault()} onClick={toggle}>
			{listening ? <Square /> : <Mic />}
			{listening ? t('activity.stop', 'Stop') : t('composer.dictation.dictate', 'Dictate')}
		</Button>
	);
	return (
		<div
			className={cn(
				'absolute right-3 bottom-2 z-10 items-center gap-1 rounded-md border bg-popover p-1 text-xs text-muted-foreground shadow-sm',
				!hover || listening || busy || failed ? 'flex' : 'hidden group-hover/pane:flex'
			)}
		>
			<span role={failed ? 'alert' : 'status'} className={cn('max-w-64 truncate px-1.5 tabular-nums empty:hidden', failed && 'text-destructive')}>
				{status}
			</span>
			{listening && (
				<Button
					type="button"
					variant="ghost"
					size="icon-xs"
					aria-label={t('composer.cancelDictation', 'Cancel dictation')}
					title={t('composer.cancelDictation', 'Cancel dictation')}
					onMouseDown={(event) => event.preventDefault()}
					onClick={() => void cancel()}
				>
					<X />
				</Button>
			)}
			<Tooltip>
				<TooltipTrigger render={off ? <span className="inline-flex">{button}</span> : button} />
				<TooltipContent side="top" className="flex-col items-start gap-1">
					<span>{`${label} (${getShortcutLabel('terminalDictate', platform)})`}</span>
					{mode === 'disabled' ? <span className="opacity-70">{t('composer.dictation.choose', 'Choose a speech-to-text provider and model in Settings.')}</span> : null}
				</TooltipContent>
			</Tooltip>
		</div>
	);
}
