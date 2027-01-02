import type { ReactElement } from 'react';

export function Resize({
	label,
	width,
	min,
	max,
	resize,
}: {
	readonly label: string;
	readonly width: number;
	readonly min: number;
	readonly max: number;
	readonly resize: (next: number) => void;
}): ReactElement {
	return (
		<button
			type="button"
			role="separator"
			aria-label={label}
			aria-orientation="vertical"
			aria-valuemin={min}
			aria-valuemax={max}
			aria-valuenow={width}
			className="absolute inset-y-0 -left-1.5 z-20 w-3 cursor-col-resize touch-none outline-none after:absolute after:inset-y-0 after:left-1/2 after:w-px after:-translate-x-1/2 hover:after:bg-sidebar-border focus-visible:after:bg-ring"
			onKeyDown={(event) => {
				if (event.key === 'ArrowLeft') resize(width + 8);
				if (event.key === 'ArrowRight') resize(width - 8);
			}}
			onPointerDown={(event) => {
				if (event.button !== 0) return;
				event.preventDefault();
				const startX = event.clientX;
				const move = (moved: PointerEvent): void => resize(width + startX - moved.clientX);
				const stop = (): void => {
					window.removeEventListener('pointermove', move);
					window.removeEventListener('pointerup', stop);
					window.removeEventListener('pointercancel', stop);
					document.body.style.cursor = '';
					document.body.style.userSelect = '';
				};
				document.body.style.cursor = 'col-resize';
				document.body.style.userSelect = 'none';
				window.addEventListener('pointermove', move);
				window.addEventListener('pointerup', stop);
				window.addEventListener('pointercancel', stop);
			}}
		/>
	);
}
