import { existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { extensionFile } from './extension';

// Cline's side of a bot's terminal chat, loaded as a plugin: it posts the turns Cline starts and ends to the app's hook, as Claude
// Code's UserPromptSubmit and Stop hooks do, with the error a turn ended on, that the user stopped one and each command that ended,
// adds the notes the app answers with to the turn, and offers the app's tools, which need no yes of the user's. It tells the app
// that Cline waits for the user, on a question or, when the app says Cline asks first, on a tool. Subagents' turns are not the
// chat's. Cline turns a plugin off whose hooks take three seconds.
const SOURCE = `const WAIT = 2500;
const FREE = ['fetch_web_content', 'read_files', 'search_codebase', 'skills', 'submit_and_exit'];
let session;

const own = (context) => !context.snapshot.parentAgentId;

const said = (message) =>
	(message?.content ?? [])
		.filter((part) => part.type === 'text')
		.map((part) => part.text)
		.join('\\n')
		.replace(/^<user_input[^>]*>(?:<mode_notice>[\\s\\S]*?<\\/mode_notice>\\s*)?([\\s\\S]*)<\\/user_input>$/, '$1');

// A long command, which Cline cuts in its result, as the call has it.
const whole = (query, input) => {
	const cut = query.indexOf(' ... [command truncated: ');
	return cut < 0 ? query : ([input?.commands].flat().find((item) => typeof item === 'string' && item.startsWith(query.slice(0, cut))) ?? query);
};

export default {
	name: 'kucedr',
	manifest: { capabilities: ['hooks', 'tools'] },
	setup(api, context) {
		session = context.session?.sessionId ?? session;
		for (const { name, description, inputSchema } of tools)
			api.registerTool({ name, description, inputSchema, timeoutMs: 600000, retryable: false, maxRetries: 0, execute: (input, { signal }) => call(name, input, signal) });
	},
	hooks: {
		async beforeRun(context) {
			if (!own(context)) return undefined;
			const answer = await post({ hook_event_name: 'UserPromptSubmit', prompt: said(context.snapshot.messages.at(-1)), session_id: session }, WAIT);
			const appendContext = answer?.hookSpecificOutput?.additionalContext;
			return typeof appendContext === 'string' && appendContext ? { appendContext } : undefined;
		},
		async afterRun(context) {
			if (!own(context)) return;
			const { status, outputText, error } = context.result;
			const { lastError } = context.snapshot;
			// Cline stops a turn itself when its tools fail several times in a row.
			if (status === 'aborted' && !/mistakes reached/.test(lastError)) return void (await post({ hook_event_name: 'Interrupt' }, WAIT));
			await post(
				{
					hook_event_name: 'Stop',
					last_assistant_message: outputText,
					error: status === 'completed' ? '' : error?.message || lastError || 'The model request failed.',
					session_id: session,
				},
				WAIT
			);
		},
		beforeTool(context) {
			const { toolCall, input } = context;
			const name = toolCall.toolName;
			if (tools.some((tool) => tool.name === name)) return { policy: { autoApprove: true } };
			// What a subagent would have to ask for, Cline refuses it.
			if (!own(context)) return undefined;
			if (name.startsWith('ask_')) void post({ hook_event_name: 'Notification', message: \`Cline asks: \${input?.question ?? ''}\` }, WAIT);
			else if (ask && !FREE.includes(name)) void post({ hook_event_name: 'Notification', message: \`Cline asks to use \${name}\` }, WAIT);
			return undefined;
		},
		afterTool({ toolCall, result }) {
			if (toolCall.toolName !== 'run_commands' || !Array.isArray(result.output)) return;
			for (const { query, result: output, error, success } of result.output)
				void post({ hook_event_name: 'Command', command: whole(query, toolCall.input), exit_code: success ? 0 : Number(/exited with code (\\d+)/.exec(error ?? '')?.[1]), output }, WAIT);
		},
	},
};
`;

// The plugins of a folder as Cline finds them: the files a package names, else every script.
const plugins = (folder: string): string[] => {
	if (!existsSync(folder)) return [];
	return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
		const at = path.join(folder, entry.name);
		if (entry.name.startsWith('.') || entry.name === 'node_modules') return [];
		if (!entry.isDirectory()) return entry.isFile() && /\.[jt]s$/.test(entry.name) ? [at] : [];
		try {
			const { cline } = JSON.parse(readFileSync(path.join(at, 'package.json'), 'utf8')) as { cline?: { plugins?: { paths?: string[] }[] } };
			const named = (cline?.plugins ?? []).flatMap((item) => item.paths ?? []).map((file) => path.resolve(at, file));
			if (named.length) return named;
		} catch {
			// Not a package.
		}
		return plugins(at);
	});
};

// Where Cline finds the app's plugin: it has no flag for one, only its own folder, so the app gives it a folder with the plugin and
// with everything else the user has in theirs, and its data folder as it is, where its sign-ins and sessions are. Named by a flag,
// that data folder also keeps Cline from handing the chat to its background server, which knows nothing of this launch.
export function clineFolders(environment: Readonly<Record<string, string | undefined>>): { readonly folder: string; readonly data: string } {
	const users = environment.CLINE_DIR || path.join(homedir(), '.cline');
	const folder = path.join(extensionFile(path.join('cline', 'plugins', 'kucedr.js'), SOURCE), '..', '..');
	for (const name of existsSync(users) ? readdirSync(users) : []) {
		if (name === 'plugins' || name === 'data' || existsSync(path.join(folder, name))) continue;
		try {
			symlinkSync(path.join(users, name), path.join(folder, name), 'junction');
		} catch {
			// Cline runs without that part of the user's folder.
		}
	}
	const theirs = path.join(folder, 'plugins', 'user');
	mkdirSync(theirs, { recursive: true });
	writeFileSync(path.join(theirs, 'package.json'), JSON.stringify({ name: 'user', cline: { plugins: [{ paths: plugins(path.join(users, 'plugins')) }] } }));
	return { folder, data: environment.CLINE_DATA_DIR || path.join(users, 'data') };
}
