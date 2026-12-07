import { useEffect, useRef, useState, type PointerEvent, type ReactElement, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

type View = { scale: number; x: number; y: number };

export function Zoomable({ children }: { readonly children: ReactNode }): ReactElement {
	const ref = useRef<HTMLDivElement>(null);
	const drag = useRef<{ x: number; y: number }>();
	const [view, setView] = useState<View>({ scale: 1, x: 0, y: 0 });

	const clamp = ({ scale, x, y }: View): View => {
		if (scale <= 1) return { scale: 1, x: 0, y: 0 };
		const maxX = ((ref.current?.clientWidth ?? 0) * (scale - 1)) / 2;
		const maxY = ((ref.current?.clientHeight ?? 0) * (scale - 1)) / 2;
		return { scale, x: Math.max(-maxX, Math.min(maxX, x)), y: Math.max(-maxY, Math.min(maxY, y)) };
	};

	useEffect(() => {
		const element = ref.current;
		if (!element) return;
		const onWheel = (event: WheelEvent): void => {
			if (!event.ctrlKey && !event.metaKey) return;
			event.preventDefault();
			setView((current) => clamp({ ...current, scale: Math.min(5, current.scale * Math.exp(-event.deltaY / 100)) }));
		};
		element.addEventListener('wheel', onWheel, { passive: false });
		return () => element.removeEventListener('wheel', onWheel);
	}, []);

	const onPointerDown = (event: PointerEvent<HTMLDivElement>): void => {
		if (view.scale === 1 || event.button !== 0) return;
		drag.current = { x: event.clientX - view.x, y: event.clientY - view.y };
		event.currentTarget.setPointerCapture(event.pointerId);
	};

	const onPointerMove = (event: PointerEvent<HTMLDivElement>): void => {
		const start = drag.current;
		if (start) setView((current) => clamp({ ...current, x: event.clientX - start.x, y: event.clientY - start.y }));
	};

	return (
		<div
			ref={ref}
			className={cn('touch-none select-none', view.scale > 1 && (drag.current ? 'cursor-grabbing' : 'cursor-grab'), view.scale === 1 && 'cursor-zoom-in')}
			onDoubleClick={() => setView((current) => clamp({ scale: current.scale > 1 ? 1 : 2, x: 0, y: 0 }))}
			onPointerDown={onPointerDown}
			onPointerMove={onPointerMove}
			onPointerUp={() => (drag.current = undefined)}
			onPointerCancel={() => (drag.current = undefined)}
		>
			<div style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }} className={cn(!drag.current && 'transition-transform duration-150')}>
				{children}
			</div>
		</div>
	);
}
