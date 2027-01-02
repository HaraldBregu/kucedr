import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { CommandSites } from '../../../shared/sites';
import { writeFileAtomic } from '../../browser/write';
import { settingsLocation } from '../../shared/settings_location';
import { isSite } from './site';
import { phrase } from '../../phrase';

const file = path.join(settingsLocation(), 'sites.json');

let sites: CommandSites = { strict: false, hosts: [] };
try {
	const saved = JSON.parse(readFileSync(file, 'utf8')) as Partial<CommandSites>;
	sites = {
		strict: saved.strict === true,
		hosts: Array.isArray(saved.hosts) ? saved.hosts.filter(isSite) : [],
	};
} catch {
	// A missing file leaves commands free to reach any public site, as before the list existed.
}

// Hosts approved for each running command, by command id.
export const opened = new Map<string, readonly string[]>();
// Hosts refused since the last command output was annotated.
export const refused = new Set<string>();

export const siteHost = (host: string): string => host.trim().toLowerCase().replace(/\.+$/, '');

export const covers = (entries: readonly string[], host: string): boolean =>
	entries.some((entry) => host === entry || host.endsWith(`.${entry}`));

export const getSites = (): CommandSites => sites;

export const listed = (host: string): boolean => !sites.strict || covers(sites.hosts, siteHost(host));

export function setSites(next: CommandSites): CommandSites {
	if (typeof next?.strict !== 'boolean' || !Array.isArray(next.hosts)) throw new Error('Invalid site list.');
	const hosts = [...new Set(next.hosts.map(siteHost))];
	const bad = hosts.find((host) => !isSite(host));
	if (bad !== undefined) throw new Error(phrase('siteName', { bad }));
	sites = { strict: next.strict, hosts };
	mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
	writeFileAtomic(file, JSON.stringify(sites));
	return sites;
}
