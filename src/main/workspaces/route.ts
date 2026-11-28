import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { BROWSER_ROUTES, type BrowserRoute } from '../../shared/browser';
import { writeFileAtomic } from '../browser/write';
import { userDataLocation } from '../shared/user_data_location';

// The route a workspace's new browser tabs take unless one is chosen, by workspace id.
const file = (): string => path.join(userDataLocation(), 'settings', 'routes.json');

function read(): Record<string, BrowserRoute> {
	try {
		return JSON.parse(readFileSync(file(), 'utf8')) as Record<string, BrowserRoute>;
	} catch {
		return {};
	}
}

export function workspaceRoute(id: string): BrowserRoute {
	const route = read()[id];
	return BROWSER_ROUTES.includes(route) ? route : 'direct';
}

export function setWorkspaceRoute(id: string, route: BrowserRoute): void {
	if (!BROWSER_ROUTES.includes(route)) throw new Error('Unknown browser connection.');
	const routes = read();
	if (route === 'direct') delete routes[id];
	else routes[id] = route;
	mkdirSync(path.dirname(file()), { recursive: true, mode: 0o700 });
	writeFileAtomic(file(), JSON.stringify(routes));
}
