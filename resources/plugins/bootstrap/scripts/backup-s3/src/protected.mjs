import fs from 'node:fs';
import path from 'node:path';

function realPath(target) {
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

export function isProtected(value, protectedRoot) {
	const fold = (target) =>
		process.platform === 'darwin' || process.platform === 'win32' ? target.toUpperCase().toLowerCase() : target;
	const resolved = fold(realPath(value));
	const root = fold(realPath(protectedRoot));
	const workspace = path.relative(path.join(root, 'workspaces'), resolved).split(path.sep);
	// Coding harness homes hold sign-ins such as Codex's; only Kucedr's own coder files are kept.
	const inCoder = path.relative(path.join(root, 'coder'), resolved);
	const coder = path.isAbsolute(inCoder) ? '..' : inCoder.split(path.sep)[0];
	return (
		(workspace[0] !== '..' && workspace[1] === 'browser') ||
		(coder !== '' && coder !== '..' && !['sessions', 'workspaces', 'projects.json', 'settings.json'].includes(coder)) ||
		['settings', 'providers', 'storage', 'browser', 'agent-browser', 'credentials']
			.map((name) => path.join(root, name))
			.some((folder) => resolved === folder || resolved.startsWith(`${folder}${path.sep}`))
	);
}
