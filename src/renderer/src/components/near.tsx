import { useEffect, useEffectEvent, useRef, type ReactElement } from 'react';

// How far outside the visible part still counts, in the window and in anything that scrolls inside it.
const NEAR = { rootMargin: '1000px 0px', scrollMargin: '1000px 0px' };

// An empty mark that says when it comes near the view, for content that is drawn only then. One that keeps the room of that content
// free also says how far into it the view reaches, from 0 to 1.
export function Near({
	className,
	onNear,
}: {
	readonly className?: string;
	readonly onNear: (reach: number) => void;
}): ReactElement {
	const mark = useRef<HTMLDivElement>(null);
	const near = useEffectEvent(onNear);
	useEffect(() => {
		if (!mark.current) return;
		if (typeof IntersectionObserver === 'undefined') return near(1);
		const observer = new IntersectionObserver((entries) => {
			const last = entries[entries.length - 1];
			const { top, height } = last.boundingClientRect;
			if (last.isIntersecting) near(height && (last.intersectionRect.bottom - top) / height);
		}, NEAR);
		observer.observe(mark.current);
		return () => observer.disconnect();
	}, []);
	return <div ref={mark} aria-hidden="true" className={className} />;
}
