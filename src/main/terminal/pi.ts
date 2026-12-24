import { extensionFile } from './extension';

// Pi's side of a bot's terminal chat, loaded with -e: it posts the turns Pi starts and ends to the app's hook, as Claude
// Code's UserPromptSubmit and Stop hooks do, with the error a turn ended on, that the user stopped one and each command that
// ended, adds the notes the app answers with to the turn as a hidden message, and offers the app's tools. When the app asks for it,
// every tool but those and the read-only ones waits for the user's yes in Pi, and the app hears that Pi waits, as from Claude
// Code's Notification hook.
// Every request gives up after a few seconds and its errors are swallowed, so the app never stops Pi.
const SOURCE = `export default function (pi) {
	let reply = '';
	let error = '';
	for (const { name, description, inputSchema } of tools)
		pi.registerTool({
			name,
			label: name,
			description,
			parameters: inputSchema,
			execute: async (id, input, signal) => ({ content: [{ type: 'text', text: await call(name, input, signal) }], details: {} }),
		});
	pi.on('before_agent_start', async (event, ctx) => {
		reply = '';
		error = '';
		if (event.messageType !== 'user') return undefined;
		const answer = await post({ hook_event_name: 'UserPromptSubmit', prompt: event.prompt, session_id: ctx.sessionManager.getSessionId() });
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
	pi.on('tool_result', (event) => {
		if (!['bash', 'powershell'].includes(event.toolName)) return;
		const { output, exit_code } = event.structuredContent ?? {};
		void post({ hook_event_name: 'Command', command: event.input?.command, exit_code, output });
	});
	if (ask)
		pi.on('tool_call', async (event, ctx) => {
			if (['read', 'grep', 'find', 'ls', ...tools.map((tool) => tool.name)].includes(event.toolName)) return undefined;
			// The app tells the user, who may not be looking at this terminal.
			void post({ hook_event_name: 'Notification', message: \`Pi asks to run \${event.toolName}\` });
			if (ctx.hasUI && (await ctx.ui.confirm(\`Allow \${event.toolName}?\`, JSON.stringify(event.input, null, 2)))) return undefined;
			return { block: true, reason: \`The user did not allow \${event.toolName}.\` };
		});
}
`;

// The path of Pi's extension, written when it is not there as it is now.
export function piExtension(): string {
	return extensionFile('kucedr-pi.mjs', SOURCE);
}
