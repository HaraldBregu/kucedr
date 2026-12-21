import path from 'node:path';
import { pathToFileURL } from 'node:url';

// A frame showing the app's own main page, which privileged IPC answers.
export const appPage = { url: pathToFileURL(path.join(process.cwd(), 'out/renderer/index.html')).href };
