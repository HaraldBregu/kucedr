// The built entry the app runs: a valid chart comes back as one HTML page, a bad one is refused.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const entry = 'dist/index.mjs';
if (!existsSync(entry) || !existsSync('dist/browser.js')) {
	console.error('chart: dist is missing, run `npm run build` first.');
	process.exit(1);
}
const input = { type: 'bar', data: [{ month: 'Jan', sales: 3 }], xKey: 'month', series: [{ key: 'sales', label: 'Sales' }] };
const drawn = spawnSync(process.execPath, [entry], { input: JSON.stringify({ input, theme: 'dark' }), encoding: 'utf8' });
if (drawn.status !== 0 || !drawn.stdout.startsWith('<!doctype html>') || !drawn.stdout.includes('"month":"Jan"')) {
	console.error(`chart: a valid chart was not drawn (exit ${drawn.status}). ${drawn.stderr}`);
	process.exit(1);
}
const refused = spawnSync(process.execPath, [entry], { input: JSON.stringify({ input: { ...input, data: [] } }), encoding: 'utf8' });
if (refused.status === 0) {
	console.error('chart: a chart without data was accepted.');
	process.exit(1);
}
console.log('ok chart: the built entry draws a chart and refuses one without data');
