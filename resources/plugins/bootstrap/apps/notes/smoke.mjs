// The page the app opens: every script and stylesheet it names is there, the built editor included.
import { existsSync, readFileSync, statSync } from 'node:fs';

const { metadata } = JSON.parse(readFileSync('manifest.json', 'utf8'));
const page = readFileSync(metadata.entry, 'utf8');
const files = [...page.matchAll(/(?:src|href)="([^":]+)"/g)].map((match) => match[1]);
const missing = files.filter((file) => !existsSync(file) || statSync(file).size === 0);
if (!files.includes('dist/editor.js') || missing.length) {
	console.error(
		`notes: ${missing.length ? `missing or empty: ${missing.join(', ')}; run \`npm run build\` first.` : `${metadata.entry} no longer loads dist/editor.js.`}`
	);
	process.exit(1);
}
console.log(`ok notes: ${metadata.entry} and the ${files.length} files it loads are there`);
