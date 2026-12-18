// The built entry the app runs, with a stand-in for the utility process: a backup of a folder that does not exist
// answers with that folder as failed, and reaches no bucket.
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const entry = path.resolve('dist/index.mjs');
if (!existsSync(entry)) {
	console.error('backup-s3: dist is missing, run `npm run build` first.');
	process.exit(1);
}
const missing = path.join(tmpdir(), 'kucedr-smoke-missing-folder');
const reply = await new Promise((resolve) => {
	process.parentPort = {
		once: (_event, listener) =>
			listener({
				data: {
					operation: 'backup',
					provider: { endpoint: 'http://127.0.0.1:9', region: 'us-east-1', bucket: 'smoke', forcePathStyle: true, accessKeyId: 'key', secretAccessKey: 'secret' },
					roots: [{ path: missing, prefix: 'smoke~00000000/', prune: true }],
					protectedRoot: path.join(tmpdir(), 'kucedr-smoke-data'),
				},
			}),
		postMessage: resolve,
	};
	import(pathToFileURL(entry).href);
});
if (reply.result?.failed?.length !== 1 || reply.result.failed[0].path !== missing || reply.result.uploaded.length !== 0) {
	console.error(`backup-s3: unexpected reply ${JSON.stringify(reply)}`);
	process.exit(1);
}
console.log('ok backup-s3: the built entry answers a backup message and reports the missing folder');
