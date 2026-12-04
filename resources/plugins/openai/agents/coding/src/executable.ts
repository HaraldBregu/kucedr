import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

// The Codex binary from @openai/codex, installed with this plugin.
export function executable(): string {
	const architecture = { x64: 'x86_64', arm64: 'aarch64' }[process.arch];
	const target = { darwin: 'apple-darwin', linux: 'unknown-linux-musl', win32: 'pc-windows-msvc' }[
		process.platform
	];
	if (!architecture || !target) throw new Error(`Codex does not support ${process.platform}/${process.arch}.`);
	const resolve = createRequire(import.meta.url).resolve;
	let root: string;
	try {
		root = dirname(resolve(`@openai/codex-${process.platform}-${process.arch}/package.json`));
	} catch {
		root = dirname(resolve('@openai/codex/package.json'));
	}
	const file = join(
		root,
		'vendor',
		`${architecture}-${target}`,
		'bin',
		process.platform === 'win32' ? 'codex.exe' : 'codex'
	);
	if (!existsSync(file)) throw new Error('The Codex executable is missing. Reinstall the OpenAI plugin.');
	return file;
}
