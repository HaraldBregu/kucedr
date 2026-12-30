import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { rpc, type Rpc } from '../../../../../src/main/coding/agents/rpc';

const PROGRAM = `
	const say = (message) => process.stdout.write(JSON.stringify(message) + '\\n');
	require('node:readline').createInterface({ input: process.stdin }).on('line', (line) => {
		const { id, method, params, result, error } = JSON.parse(line);
		if (method === 'echo') say({ id, result: { params, key: process.env.KEY ?? null, home: process.env.HOME ?? null } });
		if (method === 'refuse') say({ id, error: { message: 'No such thread.' } });
		if (method === 'ask') { process.stdout.write('not json\\n'); say({ id: 7, method: params.of, params: { a: 1 } }); }
		if (method === 'tell') say({ method: 'told', params });
		if (!method) say({ method: 'answered', params: { id, result, error } });
		if (method === 'crash') { process.stderr.write('panic: out of memory\\n', () => process.exit(3)); }
	});`;

let root: string;
let connection: Rpc;

beforeEach(() => {
	root = mkdtempSync(path.join(tmpdir(), 'rpc-'));
	writeFileSync(path.join(root, 'program.cjs'), PROGRAM);
	connection = rpc(process.execPath, [path.join(root, 'program.cjs')], { cwd: root, env: { KEY: 'k' }, name: 'Codex' });
});
afterEach(async () => {
	connection.close();
	await connection.closed;
	rmSync(root, { recursive: true, force: true });
});

it('matches each answer to its question and gives the program only its own environment', async () => {
	const [first, refused, second] = await Promise.allSettled([connection.request('echo', { n: 1 }), connection.request('refuse'), connection.request('echo', { n: 2 })]);
	expect(first).toEqual({ status: 'fulfilled', value: { params: { n: 1 }, key: 'k', home: null } });
	expect(refused).toMatchObject({ status: 'rejected', reason: { message: 'No such thread.' } });
	expect(second).toMatchObject({ status: 'fulfilled', value: { params: { n: 2 } } });
});

it('answers what the program asks, with an error when it cannot', async () => {
	const heard: object[] = [];
	const answered = (count: number): Promise<void> =>
		new Promise((resolve) => {
			connection.onNotification = (_method, params) => void (heard.push(params) === count && resolve());
		});
	let done = answered(1);
	connection.notify('ask', { of: 'approve' });
	await done;
	connection.onRequest = async (method, params) => {
		if (method === 'approve') return { decision: 'accept', params };
		throw new Error('Kucedr does not answer that.');
	};
	done = answered(3);
	connection.notify('ask', { of: 'approve' });
	connection.notify('ask', { of: 'other' });
	await done;
	expect(heard).toEqual([
		{ id: 7, error: { code: -32603, message: 'Unsupported request approve.' } },
		{ id: 7, result: { decision: 'accept', params: { a: 1 } } },
		{ id: 7, error: { code: -32603, message: 'Kucedr does not answer that.' } },
	]);
});

it('fails all that waits, with what the program said, when it goes', async () => {
	const waiting = connection.request('silent');
	connection.notify('crash');
	await expect(waiting).rejects.toThrow('panic: out of memory');
	expect((await connection.closed).message).toContain('3');
	await expect(connection.request('echo')).rejects.toThrow('panic: out of memory');
});

it('says so when there is no such program', async () => {
	const none = rpc(path.join(root, 'none'), [], { cwd: root, env: {}, name: 'Codex' });
	await expect(none.request('echo')).rejects.toThrow('ENOENT');
});
