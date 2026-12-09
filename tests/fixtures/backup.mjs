// Runs a STORAGE script outside Electron: node backup.mjs <entry> <message JSON>, reply on stdout.
import { pathToFileURL } from 'node:url';

const [entry, message] = process.argv.slice(2);
process.parentPort = {
	once: (_event, listener) => listener({ data: JSON.parse(message) }),
	postMessage: (reply) => process.stdout.write(JSON.stringify(reply)),
};
await import(pathToFileURL(entry).href);
