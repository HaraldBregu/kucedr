import { useEffect, useRef } from 'react';
import type { RealtimeVoiceUiStatus } from '../../hooks/useRealtimeVoice';

export type OrbState = {
	readonly analyser: AnalyserNode | null;
	readonly status: RealtimeVoiceUiStatus;
	readonly muted: boolean;
};

export function Orb(state: OrbState): React.JSX.Element {
	const canvas = useRef<HTMLCanvasElement>(null);
	const current = useRef(state);

	useEffect(() => {
		current.current = state;
	}, [state]);

	useEffect(() => {
		const element = canvas.current;
		if (!element || typeof WebGL2RenderingContext === 'undefined') return;
		let disposed = false;
		let stop: (() => void) | undefined;
		void import('./render').then(({ render }) => {
			if (!disposed) stop = render(element, current);
		});
		return () => {
			disposed = true;
			stop?.();
		};
	}, []);

	return (
		<canvas
			ref={canvas}
			aria-hidden="true"
			className="size-24 shrink-0 rounded-full bg-[radial-gradient(circle_at_35%_25%,white,#cadcfc_45%,#758caa)]"
		/>
	);
}
