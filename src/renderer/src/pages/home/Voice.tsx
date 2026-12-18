import { Suspense, useEffect } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import type { PersonaState } from '@/components/persona';
import { VoiceVisual } from '@/components/voice-visual';
import { TypingLoader } from '@/components/ui/loader';
import { useApp } from '@/contexts';
import { cn } from '@/lib/utils';
import { useRealtimeVoice, type RealtimeVoiceUiStatus } from './hooks/useRealtimeVoice';
import { ToolPermissionCard } from './components/ToolPermissionCard';

function formatDuration(elapsedMs: number): string {
	const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1000));
	const minutes = Math.floor(totalSeconds / 60);
	const seconds = totalSeconds % 60;
	return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function personaState(status: RealtimeVoiceUiStatus): PersonaState {
	if (status === 'thinking' || status === 'speaking') return status;
	if (status === 'listening') return 'listening';
	return 'idle';
}

export function VoicePanel({
	chatSessionId,
	onClosed,
}: {
	readonly chatSessionId: string;
	readonly onClosed: () => void;
}): React.JSX.Element {
	const voice = useRealtimeVoice({ chatSessionId, onClosed, closeOnError: false });
	const isEnding = voice.status === 'ending';
	const state = personaState(voice.status);
	const { voiceAgentAppearance } = useApp();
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
		<div className="flex flex-col items-center bg-background px-4 pb-4">
			<div className="flex h-[40rem] w-full max-w-3xl items-center justify-center overflow-hidden">
				{voice.pendingPermission ? (
					<div className="h-full w-full overflow-y-auto p-3">
						<ToolPermissionCard
							key={voice.pendingPermission.approvalId}
							permission={voice.pendingPermission}
						/>
					</div>
				) : (
					<Suspense fallback={null}>
						<VoiceVisual
							appearance={voiceAgentAppearance}
							state={state}
							level={state === 'speaking' ? 0.72 : state === 'listening' ? 0.28 : 0.16}
							size={voiceAgentAppearance === 'persona' ? 420 : 600}
						/>
					</Suspense>
				)}
			</div>
			<div className="flex w-full max-w-3xl flex-col gap-2 pt-2">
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
						Open voice settings
					</Button>
				) : null}
				<div className="flex items-center justify-center gap-2">
					<button
						type="button"
						aria-label={voice.isMuted ? 'Enable microphone' : 'Disable microphone'}
						disabled={!voice.stream || isEnding}
						onClick={() => voice.setMuted(!voice.isMuted)}
						className={cn(
							'flex size-10 items-center justify-center rounded-full border transition focus-visible:outline-none focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50',
							voice.isMuted
								? 'border-destructive/40 bg-destructive/10 text-destructive focus-visible:ring-destructive/40'
								: 'border-border bg-background/70 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/55'
						)}
					>
						{voice.isMuted ? <MicOff className="size-4" /> : <Mic className="size-4" />}
					</button>
					<button
						type="button"
						aria-label="End Voice"
						disabled={isEnding}
						onClick={() => void voice.end()}
						className="flex h-10 min-w-28 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/55 disabled:pointer-events-none disabled:opacity-50"
					>
						{isEnding ? <TypingLoader size="sm" /> : null}
						<span>{voice.status === 'error' ? 'Close' : 'End'}</span>
					</button>
					<span className="font-mono text-xs tabular-nums text-muted-foreground">
						{formatDuration(voice.elapsedMs)}
					</span>
				</div>
				{voice.isActive ? (
					<button
						type="button"
						disabled={isEnding}
						onClick={() => void voice.continueAsText()}
						className="self-center text-xs text-muted-foreground underline-offset-4 transition hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/55 disabled:pointer-events-none disabled:opacity-50"
					>
						Continue as text
					</button>
				) : null}
			</div>
		</div>
	);
}
