import { useEffect, useRef, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

const SAMPLES = [0.1, 0.5, 0.9];

export function BrowserScreen({
	targetId,
	suppressed,
	cover,
}: {
	readonly targetId: string;
	readonly suppressed?: boolean;
	readonly cover?: ReactElement;
}): ReactElement {
	const { t } = useTranslation();
	const box = useRef<HTMLDivElement>(null);
	const covered = cover !== undefined;
	useEffect(() => () => window.browserPane.view(null), []);

	// ponytail: the page is a native view above the app, so any layout or DOM change re-checks where
	// the box is and whether an app overlay covers it; an overlay shown by CSS alone (:hover) is missed
	useEffect(() => {
		const element = box.current;
		if (!element || suppressed) {
			// Hidden while a renderer overlay (the address dropdown) needs to show over the page.
			window.browserPane.view(null);
			return;
		}
		let frame = 0;
		let last = '';
		const sync = (): void => {
			frame = 0;
			const rect = element.getBoundingClientRect();
			const hidden = SAMPLES.some((across) =>
				SAMPLES.some((down) => {
					const hit = document.elementFromPoint(
						rect.left + rect.width * across,
						rect.top + rect.height * down
					);
					// A modal menu sets pointer-events: none on body, so hits fall through to <html>.
					return !element.contains(hit) && hit !== document.documentElement;
				})
			);
			const next =
				hidden || rect.width < 1 || rect.height < 1
					? null
					: { targetId, x: rect.left, y: rect.top, width: rect.width, height: rect.height, covered };
			const key = JSON.stringify(next);
			if (key === last) return;
			last = key;
			window.browserPane.view(next);
		};
		const queue = (): void => {
			frame ||= requestAnimationFrame(sync);
		};
		const again = (): void => {
			last = '';
			queue();
		};
		const resized = new ResizeObserver(queue);
		const mutated = new MutationObserver(queue);
		resized.observe(element);
		mutated.observe(document.documentElement, { subtree: true, childList: true, attributes: true });
		window.addEventListener('resize', queue);
		window.addEventListener('focus', again);
		for (const type of ['scroll', 'transitionend', 'animationend'])
			document.addEventListener(type, queue, { capture: true, passive: true });
		sync();
		return () => {
			cancelAnimationFrame(frame);
			resized.disconnect();
			mutated.disconnect();
			window.removeEventListener('resize', queue);
			window.removeEventListener('focus', again);
			for (const type of ['scroll', 'transitionend', 'animationend'])
				document.removeEventListener(type, queue, { capture: true });
		};
	}, [targetId, suppressed, covered]);

	return (
		<div ref={box} aria-label={t('browserPane.page', 'Web page')} className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto bg-background p-6">
			{cover}
		</div>
	);
}
