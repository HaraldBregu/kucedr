import fs from 'node:fs';
import path from 'node:path';

export function realPath(target) {
	let existing = path.resolve(target);
	const missing = [];
	while (!fs.existsSync(existing)) {
		const parent = path.dirname(existing);
		if (parent === existing) return path.resolve(target);
		missing.unshift(path.basename(existing));
		existing = parent;
	}
	return path.resolve(fs.realpathSync.native(existing), ...missing);
}

export function fold(target) {
	return process.platform === 'darwin' || process.platform === 'win32' ? target.toUpperCase().toLowerCase() : target;
}

export function isProtected(value, protectedRoot) {
	const resolved = fold(realPath(value));
	const root = fold(realPath(protectedRoot));
	const workspace = path.relative(path.join(root, 'workspaces'), resolved).split(path.sep);
	// Coding harness homes hold sign-ins such as Codex's; only Kucedr's own coder files are kept.
	const inCoder = path.relative(path.join(root, 'coder'), resolved);
	const coder = path.isAbsolute(inCoder) ? '..' : inCoder.split(path.sep)[0];
	const inApps = path.relative(path.join(root, 'apps'), resolved);
	const app = path.isAbsolute(inApps) ? ['..'] : inApps.split(path.sep);
	return (
		(app[0] !== '..' && (app[0] === 'debug.json' || (app.length > 1 && app[1] !== 'data'))) ||
		(workspace[0] !== '..' && workspace[1] === 'browser') ||
		(coder !== '' && coder !== '..' && !['sessions', 'workspaces', 'projects.json'].includes(coder)) ||
		['settings', 'providers', 'storage', 'browser', 'agent-browser', 'credentials', 'agents', 'logs', 'terminal']
			.map((name) => path.join(root, name))
			.some((folder) => resolved === folder || resolved.startsWith(`${folder}${path.sep}`)) ||
		// A store's copies beside it, set aside or left by a cut write, hold the same.
		['mcp/settings.json', 'mcp/tools.json', 'plugins/settings.json']
			.map((name) => path.join(root, name))
			.some((file) => resolved === file || resolved.startsWith(`${file}.`))
	);
}
