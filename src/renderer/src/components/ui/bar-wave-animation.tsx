import { useReducedMotion } from 'motion/react';
import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

type BarWaveAnimationProps = {
	active?: boolean;
	height?: number;
	className?: string;
	mediaStream?: MediaStream | null;
	analyser?: AnalyserNode | null;
};

export function BarWaveAnimation({
	active = true,
	height = 28,
	className,
	mediaStream,
	analyser,
}: BarWaveAnimationProps) {
	const wave = useRef<SVGSVGElement>(null);
	const bars = useRef<SVGPathElement>(null);
	const reducedMotion = useReducedMotion();

	useEffect(() => {
		const svg = wave.current;
		const path = bars.current;
		if (!svg || !path) return;

		const context = active && !analyser && mediaStream ? new AudioContext() : null;
		const created = context?.createAnalyser();
		if (context && created && mediaStream) {
			created.fftSize = 1024;
			context.createMediaStreamSource(mediaStream).connect(created);
			void context.resume();
		}
		const input = analyser ?? created;

		const samples = new Uint8Array(input?.fftSize ?? 0);
		const meter = { levels: new Float32Array(0), level: 0 };
		const draw = () => {
			const { levels } = meter;
			let d = '';
			for (let i = 0; i < levels.length; i++) {
				const half = 0.25 + levels[i] * (height / 2 - 2);
				d += `M${i * 5 + 2.5} ${height / 2 - half}v${2 * half}`;
			}
			path.setAttribute('d', d);
		};
		const observer = new ResizeObserver(([entry]) => {
			const count = Math.floor(entry.contentRect.width / 5);
			const next = new Float32Array(count);
			const keep = Math.min(count, meter.levels.length);
			next.set(meter.levels.subarray(meter.levels.length - keep), count - keep);
			meter.levels = next;
			draw();
		});
		observer.observe(svg);

		const timer = active && input ? window.setInterval(() => {
			input.getByteTimeDomainData(samples);
			let energy = 0;
			for (const sample of samples) energy += ((sample - 128) / 128) ** 2;
			const rms = Math.sqrt(energy / samples.length);
			const amplitude = Math.sqrt(Math.min(1, Math.max(0, rms - 0.01) * 7));
			const { levels } = meter;
			meter.level += (amplitude - meter.level) * (amplitude > meter.level ? 0.8 : 0.4);
			if (reducedMotion) {
				levels.fill(meter.level);
			} else {
				levels.copyWithin(0, 1);
				levels[levels.length - 1] = meter.level;
			}
			draw();
		}, reducedMotion ? 200 : 40) : undefined;

		return () => {
			window.clearInterval(timer);
			observer.disconnect();
			void context?.close();
		};
	}, [active, analyser, height, mediaStream, reducedMotion]);

	return (
		<svg ref={wave} aria-hidden="true" height={height} className={cn('block w-full', className)}>
			<path ref={bars} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
		</svg>
	);
}
