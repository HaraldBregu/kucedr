import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { userDataLocation } from '../shared/user_data_location';

// What every extension starts with: post tells the app's hook something and gives its answer; it gives up after a few seconds and
// its errors are swallowed, so the app never stops the program. tools are the app's for this bot, and call runs one in the app.
const SHARED = `const url = process.env.KUCEDR_TERMINAL_HOOK;
const app = process.env.KUCEDR_TERMINAL_APP;
const token = process.env.KUCEDR_TERMINAL_TOKEN;
const ask = process.env.KUCEDR_TERMINAL_ASK;
const tools = JSON.parse(process.env.KUCEDR_TERMINAL_TOOLS || '[]');

const send = (to, body, signal) =>
	fetch(to, {
		method: 'POST',
		headers: { Authorization: \`Bearer \${token}\`, 'Content-Type': 'application/json' },
		body: JSON.stringify(body),
		signal,
	});

const post = async (body, wait = 5000) => {
	if (!url || !token) return undefined;
	try {
		const response = await send(url, body, AbortSignal.timeout(wait));
		return response.status === 200 ? await response.json() : undefined;
	} catch {
		return undefined;
	}
};

const call = async (name, args, signal) => {
	const response = await send(app, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, signal);
	const { result, error } = await response.json();
	const text = error ? error.message : result.content.map((part) => part.text).join('\\n');
	if (error || result.isError) throw new Error(text);
	return text;
};

`;

// Writes the app's side of a coding agent's own program to the app's data folder, outside the app's archive since the user's program
// loads it, when it is not there as it is now, and gives its path.
export function extensionFile(name: string, source: string): string {
	const file = path.join(userDataLocation(), 'terminal', name);
	const text = SHARED + source;
	try {
		if (readFileSync(file, 'utf8') === text) return file;
	} catch {
		// Not written yet.
	}
	mkdirSync(path.dirname(file), { recursive: true });
	writeFileSync(file, text);
	return file;
}
