import { randomUUID } from 'node:crypto';
import type { CoderInteractionResponse } from '../../../shared/coding_types';
import { processLevels } from '../harness/levels';
import { stopProcesses } from '../harness/stop';
import type { AgentModule, FromHost, HostCall, HostIO, ToHost } from './protocol';
import { phrase, spoken } from '../../phrase';

// Runs one coding-agent SDK turn in a process of its own, so a hang or crash in the agent or its tools never takes down the
// app and Stop can end it by killing the process: a utility process of the app or, for a bot's turn, one of the agents
// daemon (daemon/agents.ts), which goes on when the app closes.
const port: Electron.ParentPort | undefined = process.parentPort;
const send = (message: FromHost): void => void (port ? port.postMessage(message) : process.send?.(message, () => undefined));
const controller = new AbortController();
const approvals = new Map<string, (response: CoderInteractionResponse) => void>();
const steering = new Set<(text: string) => boolean>();
// A correction can arrive before the agent is ready to take one; it waits here until then.
const early: { id: string; text: string }[] = [];
let settled = false;
// Tells the host whether the agent took the correction; once the turn has ended, none is taken.
const steer = (id: string, text: string): void =>
	send({ type: 'steered', id, taken: !settled && [...steering].some((listener) => listener(text)) });

const AGENTS: Record<string, () => Promise<{ default: AgentModule }>> = {
	cline: () => import('../agents/cline'),
	pi: () => import('../agents/pi'),
	claude: () => import('../agents/claude'),
	codex: () => import('../agents/codex'),
	opencode: () => import('../agents/opencode'),
};
const load = async (entry: string): Promise<AgentModule> => (await AGENTS[entry]()).default;
const finish = (work: Promise<unknown>): void =>
	void work
		.finally(() => {
			settled = true;
			for (const { id, text } of early.splice(0)) steer(id, text);
		})
		.then(
			(output) => send({ type: 'done', output }),
			(error: unknown) => send({ type: 'error', message: error instanceof Error ? error.message : String(error) })
		);

const io: HostIO = {
	signal: controller.signal,
	emit: (event) => send({ type: 'event', event }),
	auth: (event) => send({ type: 'auth', event }),
	saveSession: (id) => send({ type: 'session', id }),
	ask: (request) =>
		new Promise<CoderInteractionResponse>((resolve) => {
			if (controller.signal.aborted) return resolve({ approved: false });
			const requestId = randomUUID();
			approvals.set(requestId, resolve);
			send({ type: 'approve', requestId, request });
		}),
	approve: async (toolName, input) => (await io.ask({ toolName, input })).approved,
	onSteer: (listener) => {
		steering.add(listener);
		for (const { id, text } of early.splice(0)) steer(id, text);
	},
	// The agent's CLI or server is a child of this process; what they started sits below them. Once they
	// exit, their commands belong to the system and the end of the turn could no longer find them.
	reap: async () => stopProcesses((await processLevels(process.pid)).slice(1).flat()),
};

const call = async (agent: AgentModule, message: HostCall): Promise<unknown> => {
	if (message.method === 'catalog')
		return agent.catalog ? agent.catalog(message.home, message.apiKey, message.terminal) : agent.check?.(message.home);
	if (message.method === 'commands') return agent.commands?.(message.home, message.apiKey) ?? [];
	if (message.method === 'login') {
		if (!agent.login) throw new Error(phrase('harnessKey'));
		return agent.login(message.home, message.apiKey, io);
	}
	if (message.method === 'logout') return agent.logout?.(message.home, message.account);
	return message.sessionId && agent.deleteSession?.(message.home, message.sessionId);
};

controller.signal.addEventListener('abort', () => {
	for (const resolve of approvals.values()) resolve({ approved: false });
	approvals.clear();
});

const handle = (message: ToHost): void => {
	if (message.type === 'phrases') spoken.texts = message.texts;
	else if (message.type === 'approval') {
		approvals.get(message.requestId)?.(message.response);
		approvals.delete(message.requestId);
	} else if (message.type === 'steer') {
		if (steering.size || settled) steer(message.id, message.text);
		else early.push(message);
	} else if (message.type === 'abort') void io.reap().finally(() => controller.abort());
	else if (message.type === 'run') {
		Object.assign(process.env, message.env);
		finish(load(message.entry).then((agent) => agent.run(message, io)));
	} else if (message.type === 'call') finish(load(message.entry).then((agent) => call(agent, message)));
};

if (port) port.on('message', ({ data }) => handle(data as ToHost));
else {
	// For this process only, not for what the agent starts.
	delete process.env.ELECTRON_RUN_AS_NODE;
	process.on('message', (message) => handle(message as ToHost));
	// The daemon is gone, so nothing would end this turn or hear of it.
	process.on('disconnect', () => {
		void processLevels(process.pid).then((levels) => stopProcesses(levels.flat()));
		setTimeout(() => process.exit(1), 2000);
	});
}
