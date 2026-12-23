import { extensionFile } from './extension';

// OpenCode's side of a bot's terminal chat, loaded as a plugin: it posts the turns OpenCode starts and ends to the app's
// hook, as Claude Code's UserPromptSubmit and Stop hooks do, with the error a turn ended on, that the user stopped one and
// each command that ended, and adds the notes the app answers with to the message as a part only the model sees. It tells the
// app that OpenCode waits for the user, on a permission or a question, as Claude Code's Notification hook does. Subagents'
// sessions end no turn, nor does a command the user types behind an exclamation mark, after which OpenCode is idle too.
// Every request gives up after a few seconds and its errors are swallowed, so the app never stops OpenCode.
const SOURCE = `const LETTERS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

// OpenCode orders a message's parts by id, a time and then random letters; one made now goes after the message's own.
const part = () =>
	\`prt_\${((BigInt(Date.now()) * 4096n + 4095n) & 0xffffffffffffn).toString(16).padStart(12, '0')}\${Array.from({ length: 14 }, () => LETTERS[Math.floor(Math.random() * 62)]).join('')}\`;

const said = (parts) => parts.filter((item) => item.type === 'text' && !item.synthetic).map((item) => item.text).join('\\n');

export const KucedrTerminal = async ({ client }) => {
	const own = async (id) => !(await client.session.get({ path: { id } }).catch(() => undefined))?.data?.parentID;
	const errors = new Map();
	const asked = new Set();
	const rules = JSON.parse(process.env.KUCEDR_TERMINAL_RULES || 'null');
	const ruled = new Set();
	// What waits for the user, by request: OpenCode can ask several things at once and shows them one after the other. The app is
	// told the first one left, and when all are answered.
	const waits = new Map();
	let told = Promise.resolve();
	const tell = () => (told = told.then(() => post(waits.size ? { hook_event_name: 'Notification', message: [...waits.values()][0] } : { hook_event_name: 'Answered' })));
	return {
		'tool.execute.after': async (input, output) => {
			if (input.tool !== 'bash') return;
			void post({ hook_event_name: 'Command', command: input.args?.command, exit_code: output.metadata?.exit, output: output.metadata?.output });
		},
		'chat.message': async (input, output) => {
			if (!(await own(input.sessionID))) return;
			if (rules && !ruled.has(input.sessionID)) {
				ruled.add(input.sessionID);
				await client.session.update({ path: { id: input.sessionID }, body: { permission: rules } }).catch(() => undefined);
			}
			asked.add(input.sessionID);
			const answer = await post({ hook_event_name: 'UserPromptSubmit', prompt: said(output.parts), session_id: input.sessionID });
			const context = answer?.hookSpecificOutput?.additionalContext;
			if (typeof context === 'string' && context)
				output.parts.push({ id: part(), sessionID: input.sessionID, messageID: output.message.id, type: 'text', text: context, synthetic: true });
		},
		event: async ({ event }) => {
			const properties = event.properties ?? {};
			if (event.type === 'session.error' && properties.sessionID && properties.error && properties.error.name !== 'ContextOverflowError') errors.set(properties.sessionID, properties.error);
			else if (event.type === 'permission.asked' || event.type === 'question.asked') {
				waits.set(properties.id, properties.permission ? \`OpenCode asks to use \${properties.permission}\` : \`OpenCode asks: \${properties.questions?.[0]?.question ?? ''}\`);
				if (waits.size === 1) void tell();
			} else if (waits.delete(properties.requestID)) void tell();
			else if (event.type === 'session.idle') {
				const id = properties.sessionID;
				const failed = errors.get(id);
				errors.delete(id);
				if (!asked.delete(id)) return;
				waits.clear();
				const messages = (await client.session.messages({ path: { id } }).catch(() => undefined))?.data ?? [];
				const reply = messages.at(-1)?.info.role === 'assistant' ? messages.at(-1) : undefined;
				const error = reply?.info.error ?? failed;
				// A turn the user stopped is not over, as in Pi.
				if (error?.name === 'MessageAbortedError') return void (await post({ hook_event_name: 'Interrupt' }));
				// A turn ends on a tool only when the user refused it.
				const refused = reply?.parts.find((item) => item.type === 'tool' && item.state.status === 'error');
				await post({
					hook_event_name: 'Stop',
					last_assistant_message: reply ? said(reply.parts) : '',
					error: error ? error.data?.message || error.name : (refused?.state.error ?? ''),
					session_id: id,
				});
			}
		},
	};
};
`;

// The path of OpenCode's plugin, written when it is not there as it is now.
export function opencodePlugin(): string {
	return extensionFile('kucedr-opencode.mjs', SOURCE);
}
