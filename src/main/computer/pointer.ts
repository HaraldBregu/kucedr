import { setTimeout as sleep } from 'node:timers/promises';
import { BrowserWindow, screen } from 'electron';
import { getAgentCursor } from '../settings_store';

const GLIDE_MS = 300;
// The overlay is closed once the agent has been idle this long, so it never lingers as a window.
const IDLE_MS = 3000;

const PAGE = `<!doctype html><style>
html,body{margin:0;background:transparent;overflow:hidden}
svg{position:fixed;left:0;top:0;width:56px;height:56px;filter:drop-shadow(0 2px 4px rgba(0,0,0,.4));transition:transform ${GLIDE_MS}ms ease-out}
.ripple{position:fixed;left:0;top:0;width:64px;height:64px;margin:-32px 0 0 -32px;border-radius:50%;border:3px solid #2563eb;opacity:0}
.ripple.on{animation:ripple .45s ease-out}
@keyframes ripple{from{opacity:.9;scale:.3}to{opacity:0;scale:1.5}}
@media (prefers-reduced-motion:reduce){svg{transition:none}.ripple.on{animation:none}}
</style><div class="ripple"></div><svg viewBox="0 0 22 22"><path d="M3 2l15 7.5-6.5 2L9 18z" fill="#2563eb" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>
<script>
const pointer = document.querySelector('svg');
const ripple = document.querySelector('.ripple');
function move(x, y, glide) {
	pointer.style.transitionDuration = glide ? '' : '0s';
	pointer.style.transform = 'translate(' + (x - 8) + 'px,' + (y - 5) + 'px)';
}
function click(x, y) {
	ripple.style.left = x + 'px';
	ripple.style.top = y + 'px';
	ripple.classList.remove('on');
	void ripple.offsetWidth;
	ripple.classList.add('on');
}
</script>`;

let overlay: BrowserWindow | undefined;
let idle: NodeJS.Timeout | undefined;

export const pointerWindow = (): number => Number(overlay?.getMediaSourceId().split(':')[1]);

// Shows the agent's pointer at x/y (points on the main screen) in a click-through window above
// everything, kept out of screenshots so the model never sees it. A click adds a ripple there.
export async function pointer(x: number, y: number, click = false): Promise<void> {
	if (!getAgentCursor()) return;
	clearTimeout(idle);
	const glide = overlay !== undefined;
	if (!overlay) {
		overlay = new BrowserWindow({
			...screen.getPrimaryDisplay().bounds,
			transparent: true,
			backgroundColor: '#00000000',
			frame: false,
			hasShadow: false,
			focusable: false,
			resizable: false,
			movable: false,
			skipTaskbar: true,
			enableLargerThanScreen: true,
			show: false,
		});
		overlay.setIgnoreMouseEvents(true);
		overlay.setContentProtection(true);
		overlay.setAlwaysOnTop(true, 'screen-saver');
		overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
		await overlay.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(PAGE)}`);
		overlay.showInactive();
	}
	const shown = overlay;
	const at = process.platform === 'darwin' ? { x, y } : screen.screenToDipPoint({ x: Math.round(x), y: Math.round(y) });
	idle = setTimeout(() => {
		shown.destroy();
		if (overlay === shown) overlay = undefined;
	}, IDLE_MS);
	await shown.webContents.executeJavaScript(click ? `click(${at.x}, ${at.y})` : `move(${at.x}, ${at.y}, ${glide})`).catch(() => {});
	if (glide && !click) await sleep(GLIDE_MS);
}
