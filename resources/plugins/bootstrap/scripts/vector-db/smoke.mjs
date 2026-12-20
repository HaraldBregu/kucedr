// The built entry the app runs, with a stand-in for the utility process: an unknown operation is refused by name,
// and no database is reached.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const entry = path.resolve('dist/index.mjs');
if (!existsSync(entry)) {
	console.error('vector-db: dist is missing, run `npm run build` first.');
	process.exit(1);
}
const reply = await new Promise((resolve) => {
	process.parentPort = {
		once: (_event, listener) => listener({ data: { operation: 'smoke', provider: { apiKey: 'key' }, indexName: 'smoke' } }),
		postMessage: resolve,
	};
	import(pathToFileURL(entry).href);
});
if (reply.error !== 'Unknown operation: smoke') {
	console.error(`vector-db: unexpected reply ${JSON.stringify(reply)}`);
	process.exit(1);
}
console.log('ok vector-db: the built entry answers a message and refuses an unknown operation');
