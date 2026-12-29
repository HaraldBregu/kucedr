import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Mic, MicOff } from '@kucedr/icons';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { TypingLoader } from '@/components/ui/loader';
import { cn } from '@/lib/utils';
import { useRealtimeVoice, type RealtimeVoiceUiStatus } from './hooks/useRealtimeVoice';
import { Orb } from './components/orb/Orb';
import { ToolPermissionCard } from './components/ToolPermissionCard';

const STATUS: Record<RealtimeVoiceUiStatus, string> = {
	idle: 'voice.status.starting',
	'checking-permission': 'voice.status.checking',
	connecting: 'voice.status.connecting',
	listening: 'voice.status.listening',
	thinking: 'voice.status.thinking',
	speaking: 'voice.status.speaking',
	ending: 'voice.status.ending',
	error: 'voice.status.stopped',
};

function formatDuration(elapsedMs: number): string {
	const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1000));
	const minutes = Math.floor(totalSeconds / 60);
	const seconds = totalSeconds % 60;
	return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function VoicePanel({
	chatSessionId,
	onClosed,
}: {
	readonly chatSessionId: string;
	readonly onClosed: () => void;
}): React.JSX.Element {
	const { t } = useTranslation();
	const voice = useRealtimeVoice({ chatSessionId, onClosed, closeOnError: false });
	const isEnding = voice.status === 'ending';
	const navigate = useNavigate();

	useEffect(() => {
		let cancelled = false;
		void Promise.resolve().then(() => {
			if (!cancelled) void voice.start();
		});
		return () => {
			cancelled = true;
		};
	}, [voice.start]);

	return (
		<div className="flex justify-center pb-2 pt-3">
			<div className="mx-auto flex w-full max-w-4xl flex-col gap-2 bg-background px-4">
				{voice.pendingPermission ? (
					<div className="max-h-[50vh] overflow-y-auto">
						<ToolPermissionCard key={voice.pendingPermission.approvalId} permission={voice.pendingPermission} />
					</div>
				) : null}
				{voice.errorMessage ? (
					<p
						role="alert"
						className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-center text-xs leading-4 text-destructive"
					>
						{voice.errorMessage}
					</p>
				) : null}
				{voice.requiresConfiguration ? (
					<Button type="button" variant="link" size="sm" className="self-center" onClick={() => navigate('/settings/voice')}>
						{t('voice.openSettings', 'Open voice settings')}
					</Button>
				) : null}
				{/micro(ph|f)on/i.test(voice.errorMessage ?? '') ? (
					<Button type="button" variant="link" size="sm" className="self-center" onClick={() => navigate('/settings/general/media/microphone')}>
						{t('settings.access.openMicrophone')}
					</Button>
				) : null}
				<div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-border/60 bg-muted p-3 shadow-sm shadow-foreground/5 dark:border-input">
					<div className="flex items-center gap-3">
						<Orb analyser={voice.analyser} status={voice.status} muted={voice.isMuted} />
						<div>
							<p role="status" aria-live="polite" className="text-sm font-medium">
								{voice.isMuted && voice.status === 'listening' ? t('voice.microphoneOff', 'Microphone off') : t(STATUS[voice.status])}
							</p>
							<span className="font-mono text-xs tabular-nums text-muted-foreground">{formatDuration(voice.elapsedMs)}</span>
						</div>
					</div>
					<div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
						<Button
							type="button"
							variant="ghost"
							size="icon"
							aria-label={voice.isMuted ? t('voice.enableMicrophone', 'Enable microphone') : t('voice.disableMicrophone', 'Disable microphone')}
							disabled={!voice.stream || isEnding}
							onClick={() => voice.setMuted(!voice.isMuted)}
							className={cn('size-8 rounded-full', voice.isMuted && 'text-destructive hover:text-destructive')}
						>
							{voice.isMuted ? <MicOff className="size-4" /> : <Mic className="size-4" />}
						</Button>
						{voice.isActive ? (
							<Button type="button" variant="ghost" size="sm" className="h-8 rounded-full text-xs text-muted-foreground" disabled={isEnding} onClick={() => void voice.continueAsText()}>
								{t('voice.continueAsText', 'Continue as text')}
							</Button>
						) : null}
						<Button type="button" size="sm" className="h-8 min-w-16 rounded-full" aria-label={t('composer.endVoice', 'End Voice')} disabled={isEnding} onClick={() => void voice.end()}>
							{isEnding ? <TypingLoader size="sm" /> : null}
							{voice.status === 'error' ? t('common.close', 'Close') : t('composer.end', 'End')}
						</Button>
					</div>
				</div>
			</div>
		</div>
	);
}
