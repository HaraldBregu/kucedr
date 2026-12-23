import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { codexHome } from '../shared/codex_home';

type Table = { [key: string]: Table | string };

const inline = (value: Table | string): string =>
	typeof value === 'string' ? JSON.stringify(value) : `{${Object.entries(value).map(([key, item]) => `${JSON.stringify(key)}=${inline(item)}`).join(',')}}`;

// ponytail: finds what Codex itself writes when a tool is allowed for good, not tables written inline; those need a TOML reader
export function approved(home?: string): string[] {
	const file = path.join(codexHome(home), 'config.toml');
	const config = existsSync(file) ? readFileSync(file, 'utf8') : '';
	const asks: Table = {};
	let table: string[] = [];
	for (const line of config.split('\n')) {
		const header = /^\s*\[([^[].*)\]\s*(?:#.*)?$/.exec(line)?.[1];
		if (header) table = [...header.matchAll(/"((?:[^"\\]|\\.)*)"|'([^']*)'|([\w-]+)/g)].map(([, quoted, literal, bare]) => quoted ?? literal ?? bare);
		const key = /^\s*((?:default_tools_)?approval_mode)\s*=/.exec(line)?.[1];
		if (!key || table.length === 0) continue;
		let at = asks;
		for (const name of table) at = (at[name] ??= {}) as Table;
		at[key] = 'prompt';
	}
	return Object.entries(asks).flatMap(([name, value]) => ['-c', `${name}=${inline(value)}`]);
}
