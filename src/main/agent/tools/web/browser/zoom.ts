import { paneEvents, type BrowserTab } from './pane';

const STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];
const NEAR = 0.01;

export function zoom(tab: BrowserTab, direction: 'in' | 'out' | 'reset'): void {
	const contents = tab.view.webContents;
	const now = contents.getZoomFactor();
	const next =
		direction === 'reset'
			? 1
			: direction === 'in'
				? STEPS.find((step) => step > now + NEAR)
				: STEPS.findLast((step) => step < now - NEAR);
	if (next) contents.setZoomFactor(next);
	paneEvents.emit('change');
}
