let canvas: CanvasRenderingContext2D | null | undefined;

// How a CSS color shows on another at an opacity, as #rrggbb: a terminal reads its colors only as plain ones.
export function hex(background: string, color = background, opacity = 1): string {
	canvas ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
	if (!canvas) return '#000000';
	for (const [paint, alpha] of [[background, 1], [color, opacity]] as const) {
		canvas.globalAlpha = alpha;
		canvas.fillStyle = paint;
		canvas.fillRect(0, 0, 1, 1);
	}
	return `#${Array.from(canvas.getImageData(0, 0, 1, 1).data.slice(0, 3), (part) => part.toString(16).padStart(2, '0')).join('')}`;
}
