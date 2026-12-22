import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { userDataLocation } from '../shared/user_data_location';

// Pi's side of a bot's terminal chat, loaded with -e: it posts the turns Pi starts and ends to the app's hook, as Claude
// Code's UserPromptSubmit and Stop hooks do, with the error a turn ended on, or as its Interrupt hook when the user stopped it,
// and adds the notes the app answers with to the turn as a hidden message. When the app asks for it, every tool but the read-only ones waits for the user's yes in Pi, and
// the app hears that Pi waits, as from Claude Code's Notification hook.
// Every request gives up after a few seconds and its errors are swallowed, so the app never stops Pi.
const SOURCE = `const url = process.env.KUCEDR_TERMINAL_HOOK;
const token = process.env.KUCEDR_TERMINAL_TOKEN;
const ask = process.env.KUCEDR_TERMINAL_ASK;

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

export default function (pi) {
	let reply = '';
	let error = '';
	pi.on('before_agent_start', async (event) => {
		reply = '';
		error = '';
		if (event.messageType !== 'user') return undefined;
		const answer = await post({ hook_event_name: 'UserPromptSubmit', prompt: event.prompt });
		const context = answer?.hookSpecificOutput?.additionalContext;
		return typeof context === 'string' && context ? { message: { customType: 'kucedr-notes', content: context, display: false } } : undefined;
	});
	pi.on('agent_end', (event) => {
		const last = event.messages.filter((message) => message.role === 'assistant').at(-1);
		if (!last) return;
		reply = last.content.filter((part) => part.type === 'text').map((part) => part.text).join('\\n');
		error = last.stopReason === 'error' ? last.errorMessage || 'The model request failed.' : '';
	});
	pi.on('agent_settled', async (event, ctx) => {
		if (event.aborted) return void (await post({ hook_event_name: 'Interrupt' }));
		await post({
			hook_event_name: 'Stop',
			last_assistant_message: reply,
			error,
			session_id: ctx.sessionManager.getSessionId(),
			transcript_path: ctx.sessionManager.getSessionFile(),
		});
	});
	if (ask)
		pi.on('tool_call', async (event, ctx) => {
			if (['read', 'grep', 'find', 'ls'].includes(event.toolName)) return undefined;
			// The app tells the user, who may not be looking at this terminal.
			void post({ hook_event_name: 'Notification', message: \`Pi asks to run \${event.toolName}\` });
			if (ctx.hasUI && (await ctx.ui.confirm(\`Allow \${event.toolName}?\`, JSON.stringify(event.input, null, 2)))) return undefined;
			return { block: true, reason: \`The user did not allow \${event.toolName}.\` };
		});
}
`;

// Writes Pi's extension for a bot's terminal chat to the app's data folder, outside the app's archive since the user's own
// Pi program loads it, when it is not there as it is now, and gives its path.
export function piExtension(): string {
	const file = path.join(userDataLocation(), 'terminal', 'kucedr-pi.mjs');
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
