import type { BrowserWindow } from 'electron';

// The windows that show the app's own pages, the start window among them; not the Bots and browser windows, pop-ups, app windows or PDF exports.
export const mainWindows = new WeakSet<BrowserWindow>();
