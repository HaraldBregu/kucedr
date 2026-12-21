import path from 'node:path';
import { app } from 'electron';

// The utility processes' entries, built next to the main bundle (electron.vite.config.ts).
export function workerPath(name: 'coder' | 'computer' | 'agents'): string {
	return path.resolve(app.getAppPath(), path.dirname(__APP_MAIN__), `${name}.js`);
}
