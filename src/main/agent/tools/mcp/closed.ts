import { existsSync } from 'node:fs';
import { homedir, hostname } from 'node:os';
import path from 'node:path';
import { named } from '../../../coding/agents/named';
import { pluginsRoot } from '../../../plugins/plugins_root';
import { profilePath } from '../../../profile/path';
import { realPath } from '../../../shared/real_path';
import { userDataLocation } from '../../../shared/user_data_location';
import { getPermissions } from '../../permissions';
import { protectedRoots } from '../../permissions/protected';
import { isProtectedTarget } from '../../permissions/protected_target';
import { ruleMatches } from '../../permissions/rule_matches';
import type { SeenRoots } from '../../permissions/within';

const PATH = /^(?:[~\\/]|file:|[a-z]:[\\/])/i;
const MAX_PATH = 4096;

const PLACE = /path|file|dir|folder|uri|source|destination|target/i;

// Every text of the arguments, names of fields too, and whether its field is named like a place.
const texts = (value: unknown, place = false): [string, boolean][] =>
	typeof value === 'string'
		? [[value.trim(), place]]
		: value && typeof value === 'object'
			? Object.entries(value).flatMap(([key, item]) => [[key, false], ...texts(item, Array.isArray(value) ? place : PLACE.test(key))])
			: [];

const local = (text: string): string => {
	const url = /^file:/i.test(text) ? URL.parse(text) : null;
	if (url) {
		url.host = '';
		url.pathname = url.pathname.replace(process.platform === 'win32' ? /%2f|%5c/gi : /%2f/gi, '/');
	}
	const own = `~${path.basename(homedir())}`;
	const file = url?.href ?? (text.startsWith(own) && /^(?:[\\/]|$)/.test(text.slice(own.length)) ? `~${text.slice(own.length)}` : text);
	if (process.platform !== 'win32') return file;
	const share = file.replace(/^[\\/]{2}[?.][\\/]UNC[\\/]/i, '\\\\');
	const [start, host, drive] = /^[\\/]{2}([^\\/?.][^\\/]*)[\\/]([a-z])\$(?=[\\/]|$)/i.exec(share) ?? [];
	return start && (/^127\./.test(host!) || ['localhost', hostname().toLowerCase()].includes(host!.toLowerCase())) ? `${drive}:${share.slice(start.length)}` : share;
};

// Another computer's share on Windows is left out: looking it up would already contact that computer.
const remote = (text: string): boolean => process.platform === 'win32' && /^[\\/]{2}(?![?.][\\/])/.test(text);

// A text such as /repos/a/b is no path of this computer, and looking up a thousand of them takes a second.
const here = (file: string): boolean => {
	const { root } = path.parse(file);
	return existsSync(path.join(root, file.slice(root.length).split(path.sep)[0]!));
};

/** The full paths in a call's arguments that no tool may read or, for a tool that changes things, write: a server runs outside the sandbox, so nothing else stops it. */
export function closed(input: unknown, readOnly: boolean): { read: string[]; write: string[] } {
	const files = [
		...new Set(
			texts(input)
				.filter(([text]) => PATH.test(text))
				.map(([text, place]) => [local(text), place] as const)
				.filter(([text]) => !remote(text))
				.map(([text, place]) => [named(homedir(), text), place] as const)
				// A title or a sentence can begin with a path.
				.filter(([file, place]) => file.length <= MAX_PATH && here(file) && (place || !/\s/.test(file) || existsSync(file)))
				.map(([file]) => file)
		),
	];
	if (!files.length) return { read: [], write: [] };
	const roots = protectedRoots();
	const data = realPath(userDataLocation());
	const { read, write } = getPermissions();
	// Of the app's own folder only what it runs or follows stays closed for changes: a file to send can lie in the rest.
	const outer = { ...roots, write: [...roots.write.filter((root) => root !== data), pluginsRoot(), path.dirname(profilePath('SOUL.md'))] };
	const seen: SeenRoots = new Map();
	return {
		read: files.filter((file) => isProtectedTarget(file, 'read', roots, seen) || read.deny.some((rule) => ruleMatches(rule, realPath(file)))),
		write: readOnly ? [] : files.filter((file) => isProtectedTarget(file, 'write', outer, seen) || write.deny.some((rule) => ruleMatches(rule, realPath(file)))),
	};
}
