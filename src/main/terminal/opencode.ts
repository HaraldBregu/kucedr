import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { userDataLocation } from '../shared/user_data_location';

// OpenCode's side of a bot's terminal chat, loaded as a plugin: it posts the turns OpenCode starts and ends to the app's
// hook, as Claude Code's UserPromptSubmit and Stop hooks do, with the error a turn ended on, and adds the notes the app
// answers with to the message as a part only the model sees. It tells the app that OpenCode waits for the user, on a
// permission or a question, as Claude Code's Notification hook does, and when nothing waits any more, since a click answers too.
// Subagents' sessions end no turn.
// Every request gives up after a few seconds and its errors are swallowed, so the app never stops OpenCode.
const SOURCE = `const url = process.env.KUCEDR_TERMINAL_HOOK;
const token = process.env.KUCEDR_TERMINAL_TOKEN;
const LETTERS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

const post = async (body) => {
	if (!url || !token) return undefined;
	try {
		const response = await fetch(url, {
			method: 'POST',
			headers: { Authorization: \`Bearer \${token}\`, 'Content-Type': 'application/json' },
			body: JSON.stringify(body),
			signal: AbortSignal.timeout(5000),
		});
		return response.status === 200 ? await response.json() : undefined;
	} catch {
		return undefined;
	}
};

// OpenCode orders a message's parts by id, a time and then random letters; one made now goes after the message's own.
const part = () =>
	\`prt_\${((BigInt(Date.now()) * 4096n + 4095n) & 0xffffffffffffn).toString(16).padStart(12, '0')}\${Array.from({ length: 14 }, () => LETTERS[Math.floor(Math.random() * 62)]).join('')}\`;

const said = (parts) => parts.filter((item) => item.type === 'text' && !item.synthetic).map((item) => item.text).join('\\n');

export const KucedrTerminal = async ({ client }) => {
	const own = async (id) => !(await client.session.get({ path: { id } }).catch(() => undefined))?.data?.parentID;
	const errors = new Map();
	// What waits for the user, by request; OpenCode shows one at a time.
	const waits = new Map();
	const wait = () => void post(waits.size ? { hook_event_name: 'Notification', message: waits.values().next().value } : { hook_event_name: 'Answered' });
	return {
		'chat.message': async (input, output) => {
			if (!(await own(input.sessionID))) return;
			const answer = await post({ hook_event_name: 'UserPromptSubmit', prompt: said(output.parts) });
			const context = answer?.hookSpecificOutput?.additionalContext;
			if (typeof context === 'string' && context)
				output.parts.push({ id: part(), sessionID: input.sessionID, messageID: output.message.id, type: 'text', text: context, synthetic: true });
		},
		event: async ({ event }) => {
			const properties = event.properties ?? {};
			if (event.type === 'session.error' && properties.sessionID && properties.error) errors.set(properties.sessionID, properties.error);
			else if (event.type === 'permission.asked' || event.type === 'question.asked') {
				waits.set(properties.id, event.type === 'permission.asked' ? \`OpenCode asks to use \${properties.permission}\` : \`OpenCode asks: \${properties.questions?.[0]?.question ?? ''}\`);
				if (waits.size === 1) wait();
			} else if (['permission.replied', 'question.replied', 'question.rejected'].includes(event.type)) {
				if (waits.delete(properties.requestID)) wait();
			} else if (event.type === 'session.idle') {
				const id = properties.sessionID;
				const failed = errors.get(id);
				errors.delete(id);
				if (!(await own(id))) return;
				waits.clear();
				const messages = (await client.session.messages({ path: { id } }).catch(() => undefined))?.data ?? [];
				const reply = messages.at(-1)?.info.role === 'assistant' ? messages.at(-1) : undefined;
				const error = reply?.info.error ?? failed;
				// The user may go on after they stopped a turn, as in Pi.
				if (error?.name === 'MessageAbortedError') return void (await post({ hook_event_name: 'Interrupt' }));
				await post({
					hook_event_name: 'Stop',
					last_assistant_message: reply ? said(reply.parts) : '',
					error: error ? error.data?.message || error.name : '',
					session_id: id,
				});
			}
		},
	};
};
`;

// Writes OpenCode's plugin for a bot's terminal chat to the app's data folder, outside the app's archive since the user's own
// OpenCode program loads it, when it is not there as it is now, and gives its path.
export function opencodePlugin(): string {
	const file = path.join(userDataLocation(), 'terminal', 'kucedr-opencode.mjs');
	let current: string;
	try {
		current = readFileSync(file, 'utf8');
	} catch {
		current = '';
	}
	if (current !== SOURCE) {
		mkdirSync(path.dirname(file), { recursive: true });
		writeFileSync(file, SOURCE);
	}
	return file;
}
