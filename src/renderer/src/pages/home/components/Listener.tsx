import { useEffect, useRef } from 'react';

const BARS = 72;

export function Listener({ analyser, active }: { readonly analyser: AnalyserNode | null; readonly active: boolean }): React.JSX.Element {
	const ref = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const bars = Array.from(ref.current?.children ?? []) as HTMLElement[];
		const data = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
		const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		let frame = 0;
		const draw = (time: number): void => {
			if (data && active) analyser?.getByteFrequencyData(data);
			bars.forEach((bar, index) => {
				// ponytail: middle bars read the low bins, where speech carries most energy
				const edge = Math.abs(index - (BARS - 1) / 2) / (BARS / 2);
				const level = data && active ? data[2 + Math.floor(edge * data.length * 0.3)] / 255 : 0;
				const rest = still ? 0.08 : 0.08 + 0.04 * Math.sin(time / 380 + index / 2);
				bar.style.transform = `scaleY(${Math.max(rest, level * (1 - edge * 0.6))})`;
			});
			if (!still || active) frame = requestAnimationFrame(draw);
		};
		frame = requestAnimationFrame(draw);
		return () => cancelAnimationFrame(frame);
	}, [analyser, active]);

	return (
		<div ref={ref} aria-hidden="true" className="-mx-2 flex h-44 max-h-[26vh] items-center gap-[0.45%]">
			{Array.from({ length: BARS }, (_, index) => (
				<span key={index} className="h-full flex-1 origin-center [transform:scaleY(0.08)] rounded-full bg-foreground/80 will-change-transform" />
			))}
		</div>
	);
}
