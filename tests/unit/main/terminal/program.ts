import { readFileSync } from 'node:fs';
import { closeHooks } from '../../../../src/main/tasks/tasks_hook_close';
import { hookDigest } from '../../../../src/main/tasks/tasks_hook_digest';
import { serveHooks } from '../../../../src/main/tasks/tasks_hook_serve';
import { hooks, type HookAnswer } from '../../../../src/main/tasks/tasks_hook_state';
import { hookUrl } from '../../../../src/shared/hook';

const ID = 'terminal-program';
const TOKEN = 'launch-token';

export const TOOL = { name: 'bot_message', description: 'Sends a message.', inputSchema: { type: 'object' as const } };

export interface App {
	readonly env: Record<string, string>;
	readonly heard: Record<string, unknown>[];
	answer: (event: Record<string, unknown>) => HookAnswer;
	readonly until: (count: number) => Promise<void>;
	readonly close: () => void;
}

export async function app(): Promise<App> {
	const heard: Record<string, unknown>[] = [];
	const port = await serveHooks((_id, body) => {
		const event = JSON.parse(body) as Record<string, unknown>;
		heard.push(event);
		return told.answer(event);
	}, 0);
	hooks.set(ID, hookDigest(TOKEN));
	const url = hookUrl(port, ID);
	const told: App = {
		env: { KUCEDR_TERMINAL_HOOK: url, KUCEDR_TERMINAL_APP: url, KUCEDR_TERMINAL_TOKEN: TOKEN, KUCEDR_TERMINAL_TOOLS: JSON.stringify([TOOL]) },
		heard,
		answer: () => 202,
		until: async (count) => {
			for (let tries = 0; heard.length < count && tries < 100; tries += 1) await new Promise((resolve) => setTimeout(resolve, 10));
			await new Promise((resolve) => setTimeout(resolve, 20));
		},
		close: closeHooks,
	};
	return told;
}

export const notes = (text: string): HookAnswer => ({ status: 200, json: { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: text } } });

export function loaded<T>(file: string, exported: string, env: Record<string, string>): T {
	const source = readFileSync(file, 'utf8');
	if (!source.includes(exported)) throw new Error(`${file} has no ${exported}`);
	return new Function('process', source.replace(exported, 'return ')).call(undefined, { env }) as T;
}
