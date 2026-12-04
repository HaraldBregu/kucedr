import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { acpAgent } from '../../../../../../src/main/coding/host/acp';
import { which } from '../../../../../../src/main/coding/harness/which';
import type { AgentModule, HostIO } from '../../../../../../src/main/coding/host/protocol';

const acp = acpAgent({
	name: 'OpenCode',
	command: 'opencode',
	args: ['acp'],
	install: 'https://opencode.ai',
});

interface Prompt {
	readonly type: 'text' | 'select';
	readonly key: string;
	readonly message: string;
	readonly options?: readonly { label: string; value: string }[];
	readonly when?: { key: string; op: 'eq' | 'neq'; value: string };
}
interface Method {
	readonly type: 'oauth' | 'api';
	readonly label: string;
	readonly prompts?: readonly Prompt[];
}

// OpenCode keeps one sign-in per provider in its own auth.json, shared with the opencode command.
const stored = async (): Promise<string[]> => {
	const data = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
	const text = await readFile(path.join(data, 'opencode', 'auth.json'), 'utf8').catch(() => '{}');
	return Object.keys(JSON.parse(text) as Record<string, unknown>);
};

// A headless `opencode serve` on a free local port, for the sign-in calls the opencode command makes.
const serve = async (signal?: AbortSignal) => {
	const environment = process.env as Record<string, string>;
	const executable = which('opencode', environment);
	if (!executable) throw new Error('OpenCode is not installed. Install it with: https://opencode.ai');
	const password = randomUUID();
	const child = spawn(executable, ['serve', '--port', '0', '--hostname', '127.0.0.1'], {
		env: { ...environment, OPENCODE_SERVER_PASSWORD: password },
		stdio: ['ignore', 'pipe', 'pipe'],
		windowsHide: true,
	});
	const close = (): void => void child.kill();
	signal?.addEventListener('abort', close, { once: true });
	const url = await new Promise<string>((resolve, reject) => {
		let output = '';
		child.stdout.on('data', (data: Buffer) => {
			output += data.toString();
			const match = /listening on (http:\/\/\S+)/.exec(output);
			if (match) resolve(match[1]);
		});
		child.on('exit', (code) => reject(new Error(`OpenCode stopped (${code ?? 'signal'}).`)));
	});
	const authorization = `Basic ${Buffer.from(`opencode:${password}`).toString('base64')}`;
	const request = async <T>(method: string, route: string, body?: unknown): Promise<T> => {
		const response = await fetch(url + route, {
			method,
			headers: { authorization, 'content-type': 'application/json' },
			...(body === undefined ? {} : { body: JSON.stringify(body) }),
			...(signal ? { signal } : {}),
		});
		if (!response.ok) throw new Error(`OpenCode: ${(await response.text()) || response.statusText}`);
		return (await response.json()) as T;
	};
	return { request, close };
};

const ask = async (
	io: HostIO,
	question: string,
	options?: readonly string[],
	secret?: boolean,
	provider?: string
): Promise<string> => {
	const response = await io.ask({
		toolName: 'login',
		input: question,
		kind: 'input',
		questions: [
			{ id: 'answer', question, ...(options ? { options } : {}), ...(secret ? { secret } : {}), ...(provider ? { provider } : {}) },
		],
	});
	const answer = response.answers?.answer;
	if (!response.approved || !answer) throw new Error('OpenCode sign-in cancelled.');
	return answer;
};

// Signs in to one of OpenCode's providers with OAuth or an API key, next to the ones already signed in.
const login: AgentModule['login'] = async (_home, _apiKey, io) => {
	const server = await serve(io.signal);
	try {
		const [{ all }, methods] = await Promise.all([
			server.request<{ all: { id: string; name: string }[] }>('GET', '/provider'),
			server.request<Record<string, Method[]>>('GET', '/provider/auth'),
		]);
		const providers = [...all].sort((left, right) => left.name.localeCompare(right.name));
		const name = await ask(io, 'Choose the provider OpenCode signs in to.', providers.map((provider) => provider.name));
		const provider = providers.find((item) => item.name === name);
		if (!provider) throw new Error(`OpenCode has no provider ${name}.`);
		const choices = methods[provider.id] ?? [{ type: 'api', label: 'API key' }];
		const label = choices.length > 1 ? await ask(io, `Sign in to ${provider.name} with`, choices.map((m) => m.label)) : '';
		const index = Math.max(0, choices.findIndex((method) => method.label === label));
		const method = choices[index];
		const inputs: Record<string, string> = {};
		for (const prompt of method.prompts ?? []) {
			if (prompt.when && (inputs[prompt.when.key] === prompt.when.value) !== (prompt.when.op === 'eq')) continue;
			const answer = await ask(io, prompt.message, prompt.options?.map((option) => option.label));
			inputs[prompt.key] = prompt.options?.find((option) => option.label === answer)?.value ?? answer;
		}
		if (method.type === 'api') {
			const key = await ask(io, `API key for ${provider.name}`, undefined, true, provider.id);
			await server.request('PUT', `/auth/${encodeURIComponent(provider.id)}`, {
				type: 'api',
				key,
				...(Object.keys(inputs).length ? { metadata: inputs } : {}),
			});
			return { configured: true, type: 'api_key', source: provider.id };
		}
		const route = `/provider/${encodeURIComponent(provider.id)}/oauth`;
		const started = await server.request<{ url: string; method: 'auto' | 'code'; instructions: string }>(
			'POST',
			`${route}/authorize`,
			{ method: index, ...(Object.keys(inputs).length ? { inputs } : {}) }
		);
		io.auth({ type: 'auth-url', url: started.url, ...(started.instructions ? { instructions: started.instructions } : {}) });
		const code = started.method === 'code' ? await ask(io, started.instructions || 'Paste the code from the browser.') : '';
		if (!(await server.request<boolean>('POST', `${route}/callback`, { method: index, ...(code ? { code } : {}) })))
			throw new Error(`OpenCode could not sign in to ${provider.name}.`);
		return { configured: true, type: 'oauth', source: provider.id };
	} finally {
		server.close();
	}
};

// Signs out of one provider, or of every provider OpenCode is signed in to.
const logout = async (_home: string, account?: string): Promise<void> => {
	const server = await serve();
	try {
		for (const id of account ? [account] : await stored())
			await server.request('DELETE', `/auth/${encodeURIComponent(id)}`);
	} finally {
		server.close();
	}
};

// The models a new session offers, and the providers OpenCode keeps a sign-in for.
const catalog: AgentModule['catalog'] = async (home) => {
	const ids = await stored();
	const { models } = (await acp.catalog?.(home)) ?? { models: [] };
	const names = new Map(models.map((model) => [model.id.split('/')[0], model.name.split(' · ')[0]]));
	return {
		...(ids.length ? { account: 'oauth' as const } : {}),
		accounts: ids.map((id) => ({ id, name: names.get(id) ?? id })),
		models,
	};
};

export default { ...acp, login, logout, catalog } satisfies AgentModule;
