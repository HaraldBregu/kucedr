import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import type { AgentModule, FromHost, HostIO, ToHost } from './protocol';

// Runs one coding-agent SDK turn in a utility process, so a hang or crash in the agent or its
// tools never takes down the app and Stop can end it by killing the process.
const send = (message: FromHost): void => process.parentPort.postMessage(message);
const controller = new AbortController();
const approvals = new Map<string, (approved: boolean) => void>();
const steering = new Set<(text: string) => void>();

const load = async (entry: string): Promise<AgentModule> =>
	((await import(pathToFileURL(entry).href)) as { default: AgentModule }).default;
const finish = (work: Promise<string>): void =>
	void work.then(
		(output) => send({ type: 'done', output }),
		(error: unknown) => send({ type: 'error', message: error instanceof Error ? error.message : String(error) })
	);

const io: HostIO = {
	signal: controller.signal,
	emit: (event) => send({ type: 'event', event }),
	saveSession: (id) => send({ type: 'session', id }),
	approve: (toolName, input) =>
		new Promise<boolean>((resolve) => {
			if (controller.signal.aborted) return resolve(false);
			const requestId = randomUUID();
			approvals.set(requestId, resolve);
			send({ type: 'approve', requestId, toolName, input });
		}),
	onSteer: (listener) => void steering.add(listener),
};

controller.signal.addEventListener('abort', () => {
	for (const resolve of approvals.values()) resolve(false);
	approvals.clear();
});

process.parentPort.on('message', ({ data }) => {
	const message = data as ToHost;
	if (message.type === 'approval') {
		approvals.get(message.requestId)?.(message.approved);
		approvals.delete(message.requestId);
	} else if (message.type === 'steer') for (const listener of steering) listener(message.text);
	else if (message.type === 'abort') controller.abort();
	else if (message.type === 'run') {
		Object.assign(process.env, message.env);
		finish(load(message.entry).then((agent) => agent.run(message, io)));
	} else if (message.type === 'check')
		finish(load(message.entry).then(async (agent) => (await agent.check?.(message.cwd), '')));
});
