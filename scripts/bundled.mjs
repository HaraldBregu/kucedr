import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const { devDependencies: dev = {} } = JSON.parse(readFileSync('package.json', 'utf8'));
// Vite bundles the renderer's packages into out/renderer, so they ship though they are devDependencies.
const renderer = readdirSync('src/renderer', { recursive: true })
	.filter((file) => /\.(tsx?|css)$/.test(file))
	.map((file) => readFileSync(path.join('src/renderer', file), 'utf8'))
	.join('\n');
export const bundled = Object.keys(dev).filter((name) =>
	new RegExp(`['"]${name.replaceAll('.', '\\.')}(/[^'"]*)?['"]`).test(renderer)
);
