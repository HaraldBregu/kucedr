import { createRequire } from 'node:module';
import path from 'node:path';
import { buildSync } from 'esbuild';

type Conf = new (options: object) => object;

const shared = globalThis as { fileStore?: Conf };

function load(): Conf {
	const entry = path.resolve(__dirname, '../../../../node_modules/conf/dist/source/index.js');
	const built = buildSync({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', write: false });
	const loaded = { exports: {} as { default: Conf } };
	new Function('module', 'exports', 'require', built.outputFiles[0].text)(loaded, loaded.exports, createRequire(entry));
	return loaded.exports.default;
}

export default class Store extends (shared.fileStore ??= load()) {
	constructor(options: { name?: string; cwd?: string }) {
		super({ ...options, configName: options.name ?? 'config', projectVersion: '1.0.0' });
	}
}
