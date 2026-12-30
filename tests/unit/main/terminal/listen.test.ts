import { randomUUID } from 'node:crypto';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { BotTerminal, TerminalLaunch } from '../../../../src/main/terminal/bot';
import { listenTurns } from '../../../../src/main/terminal/listen';
import { closeHooks } from '../../../../src/main/tasks/tasks_hook_close';
import { hookRun } from '../../../../src/main/tasks/tasks_hook_run';
import { serveHooks } from '../../../../src/main/tasks/tasks_hook_serve';
import { runners } from '../../../../src/main/tasks/tasks_hook_state';
import { hookUrl } from '../../../../src/shared/hook';

type Bot = jest.Mocked<Pick<BotTerminal, 'working' | 'rested' | 'ran' | 'asking' | 'ended'>> & { memory: jest.Mock; tools: { list: []; answer: jest.Mock } };

const BLANK = '\u2800';

const listening = (more: Partial<TerminalLaunch> = {}, known: string | undefined = ''): { launch: TerminalLaunch; bot: Bot } => {
	const launch: TerminalLaunch = { id: `terminal-${randomUUID()}`, token: randomUUID(), program: 'claude', session: 'chat-1', workspace: 'default', ...more };
	const bot: Bot = {
		memory: jest.fn(async () => ''),
		tools: { list: [], answer: jest.fn(async ({ id }) => ({ status: 200, json: { jsonrpc: '2.0', id, result: { tools: ['bot_message'] } } })) },
		working: jest.fn(),
		rested: jest.fn(),
		ran: jest.fn(),
		asking: jest.fn(),
		ended: jest.fn(),
	};
	listenTurns(launch, bot as never, known);
	return { launch, bot };
};

const post = async (launch: TerminalLaunch, event: object | string, token = launch.token, method = 'POST') => {
	const response = await fetch(hookUrl(await serveHooks(hookRun, 0), launch.id), {
		method,
		headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
		...(method === 'POST' ? { body: typeof event === 'string' ? event : JSON.stringify(event) } : {}),
	});
	const text = await response.text();
	return { status: response.status, ...(text ? { json: JSON.parse(text) } : {}) };
};

const prompt = (text: string, more: object = {}): object => ({ hook_event_name: 'UserPromptSubmit', prompt: text, ...more });
const stop = (reply: string, more: object = {}): object => ({ hook_event_name: 'Stop', last_assistant_message: reply, session_id: 'own-1', ...more });

afterEach(() => {
	runners.clear();
	closeHooks();
});

describe('who may tell the app of a terminal', () => {
	it('hears nobody without the token of that very launch', async () => {
		const { launch, bot } = listening();
		const { launch: other } = listening();
		await expect(post(launch, stop('Forged.'), 'nope')).resolves.toEqual({ status: 401 });
		await expect(post(launch, stop('Forged.'), other.token)).resolves.toEqual({ status: 401 });
		await expect(post(launch, { jsonrpc: '2.0', id: 1, method: 'tools/call' }, other.token)).resolves.toEqual({ status: 401 });
		await expect(post({ ...launch, id: `terminal-${randomUUID()}` }, stop('Forged.'))).resolves.toEqual({ status: 404 });
		expect(bot.ended).not.toHaveBeenCalled();
		expect(bot.tools.answer).not.toHaveBeenCalled();

		await expect(post(launch, stop('Done.'))).resolves.toEqual({ status: 202 });
		expect(bot.ended).toHaveBeenCalledTimes(1);
	});

	it('refuses what is no JSON and a stream of its own', async () => {
		const { launch, bot } = listening();
		await expect(post(launch, '{"hook_event_name":')).resolves.toEqual({ status: 400 });
		await expect(post(launch, {}, launch.token, 'GET')).resolves.toEqual({ status: 405 });
		await expect(post(launch, { hook_event_name: 'SessionStart' })).resolves.toEqual({ status: 202 });
		expect(bot.ended).not.toHaveBeenCalled();
		expect(bot.working).not.toHaveBeenCalled();
	});

	it('answers a call of the app tools with what the bot tools say', async () => {
		const { launch, bot } = listening();
		const request = { jsonrpc: '2.0', id: 7, method: 'tools/list' };
		await expect(post(launch, request)).resolves.toEqual({ status: 200, json: { jsonrpc: '2.0', id: 7, result: { tools: ['bot_message'] } } });
		expect(bot.tools.answer).toHaveBeenCalledWith(request);
	});
});

describe('a turn of Claude Code', () => {
	it('starts with what the user wrote and ends with the reply', async () => {
		const { launch, bot } = listening();
		const before = Date.now();
		await post(launch, prompt(`${BLANK}Fix the form`, { session_id: 'own-1', source: 'user' }));
		const [asked, startedAt, quietly, wrote, resume] = bot.working.mock.calls[0];
		expect([asked, quietly, resume]).toEqual(['Fix the form', false, 'own-1']);
		expect(startedAt).toBeGreaterThanOrEqual(before);
		expect(wrote).toBe(startedAt);

		await post(launch, stop('Fixed.', { transcript_path: '/tmp/own-1.jsonl' }));
		expect(bot.ended).toHaveBeenCalledTimes(1);
		expect(bot.ended).toHaveBeenCalledWith({ asked: 'Fix the form', reply: 'Fixed.', startedAt, endedAt: expect.any(Number), resume: 'own-1', transcript: '/tmp/own-1.jsonl' });
	});

	it('gives the memory again only when it changed since the program had it', async () => {
		const { launch, bot } = listening({}, 'Likes tabs.');
		bot.memory.mockResolvedValue('Likes tabs.');
		await expect(post(launch, prompt('One'))).resolves.toEqual({ status: 202 });

		bot.memory.mockResolvedValue('Likes spaces.');
		const { status, json } = await post(launch, prompt('Two'));
		expect(status).toBe(200);
		expect(json.hookSpecificOutput).toEqual({ hookEventName: 'UserPromptSubmit', additionalContext: expect.stringMatching(/Likes spaces\.$/) });
		await expect(post(launch, prompt('Three'))).resolves.toEqual({ status: 202 });

		bot.memory.mockResolvedValue('');
		await expect(post(launch, prompt('Four'))).resolves.toMatchObject({ json: { hookSpecificOutput: { additionalContext: 'Your memory is empty.' } } });

		bot.memory.mockRejectedValue(new Error('locked'));
		await expect(post(launch, prompt('Five'))).resolves.toEqual({ status: 202 });
	});

	it('leaves the memory out of a message that was written while the app was closed', async () => {
		const { launch, bot } = listening({}, 'Old.');
		bot.memory.mockResolvedValue('New.');
		const at = Date.now() - 60_000;
		expect(await runners.get(launch.id)!(JSON.stringify(prompt('Earlier')), at)).toBe(202);
		expect(bot.working).toHaveBeenCalledWith('Earlier', at, false, at, undefined);
		expect(await runners.get(launch.id)!(JSON.stringify(prompt('Now')))).toMatchObject({ status: 200 });
	});

	it.each([
		['the program has listed the app tools', 300, { jsonrpc: '2.0', id: 1, method: 'tools/list' }],
		['three seconds are over', 3000, undefined],
	])('waits with its first message until %s', async (_name, ms, listing) => {
		jest.useFakeTimers();
		try {
			const { launch } = listening({ task: 'Fix the form' });
			const run = runners.get(launch.id)!;
			const answered = jest.fn();
			void Promise.resolve(run(JSON.stringify(prompt('Fix the form')))).then(answered);
			if (listing) await run(JSON.stringify(listing));
			await jest.advanceTimersByTimeAsync(ms - 1);
			expect(answered).not.toHaveBeenCalled();
			await jest.advanceTimersByTimeAsync(1);
			expect(answered).toHaveBeenCalledWith(202);
		} finally {
			jest.useRealTimers();
		}
	});

	it('goes on while a subagent works and ends once, with the question it began with', async () => {
		const { launch, bot } = listening();
		await post(launch, prompt('Review the code'));
		const [, startedAt] = bot.working.mock.calls[0];
		await post(launch, stop('Started a reviewer.', { background_tasks: [{ type: 'subagent' }] }));
		expect(bot.ended).not.toHaveBeenCalled();
		expect(bot.working).toHaveBeenLastCalledWith('Review the code', startedAt, true);

		await post(launch, prompt('<task-notification><task-id>a1</task-id><summary>done</summary></task-notification>'));
		expect(bot.working).toHaveBeenLastCalledWith('Review the code', startedAt, false, undefined, undefined);
		await post(launch, stop('No faults.'));
		expect(bot.ended).toHaveBeenCalledTimes(1);
		expect(bot.ended).toHaveBeenCalledWith(expect.objectContaining({ asked: 'Review the code', reply: 'No faults.', startedAt }));
	});

	it('ends with work left behind when only a shell or a timer still runs', async () => {
		const { launch, bot } = listening();
		await post(launch, prompt('Start the server'));
		await post(launch, stop('It runs.', { background_tasks: [{ type: 'shell' }] }));
		await post(launch, stop('It runs.', { background_tasks: [], session_crons: [{ id: 'c' }] }));
		await post(launch, stop('It runs.', { background_tasks: [], session_crons: [] }));
		expect(bot.ended.mock.calls.map(([turn]) => turn.behind)).toEqual([true, true, undefined]);
	});

	it('takes what the program tells itself for no message of the user', async () => {
		const { launch, bot } = listening();
		await post(launch, prompt('Watch the build'));
		await post(launch, stop('Watching.'));
		await post(launch, prompt('The timer is up.', { source: 'system' }));
		expect(bot.working).toHaveBeenLastCalledWith('Watch the build', expect.any(Number), false, 0, undefined);
	});

	it('names the error of a turn that failed', async () => {
		const { launch, bot } = listening();
		await post(launch, prompt('Go'));
		await post(launch, { hook_event_name: 'StopFailure', error: 'rate_limit', error_details: 'Resets at 5pm', last_assistant_message: 'half a reply' });
		await post(launch, { hook_event_name: 'StopFailure', error: 'overloaded', last_assistant_message: 'API Error' });
		await post(launch, { hook_event_name: 'StopFailure' });
		await post(launch, { hook_event_name: 'Stop', last_assistant_message: '', error: 'No credit.' });
		expect(bot.ended.mock.calls.map(([{ reply, error }]) => [reply, error])).toEqual([
			['', 'rate_limit: Resets at 5pm'],
			['', 'overloaded: API Error'],
			['', 'unknown'],
			['', 'No credit.'],
		]);
	});

	it('only rests when the user stops it, and forgets the subagent it waited for', async () => {
		const { launch, bot } = listening();
		await post(launch, prompt('Review the code'));
		await post(launch, stop('Started a reviewer.', { background_tasks: [{ type: 'workflow' }] }));
		await post(launch, { hook_event_name: 'Interrupt' });
		expect(bot.rested).toHaveBeenCalledTimes(1);
		expect(bot.ended).not.toHaveBeenCalled();
		await post(launch, prompt('Only list the files'));
		expect(bot.working).toHaveBeenLastCalledWith('Only list the files', expect.any(Number), false, expect.any(Number), undefined);
	});

	it('tells what it waits for and that it was answered', async () => {
		const { launch, bot } = listening({ program: 'opencode' });
		await post(launch, { hook_event_name: 'Notification', message: 'OpenCode asks to use bash' });
		await post(launch, { hook_event_name: 'Answered' });
		expect(bot.asking.mock.calls).toEqual([['OpenCode asks to use bash'], ['']]);
	});
});

describe('the commands of a program', () => {
	const shell = (command: string, more: object): object => ({ hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command }, ...more });

	it('are told with the exit code Claude Code gives them', async () => {
		const { launch, bot } = listening();
		await post(launch, shell('npm test', { tool_response: { stdout: 'ok\n', stderr: 'slow' } }));
		await post(launch, shell('grep x', { tool_response: { stdout: '', stderr: '', returnCodeInterpretation: 'No matches found' } }));
		await post(launch, shell('sleep 900', { tool_response: { stdout: 'zzz', timedOutAfterMs: 600_000 } }));
		await post(launch, { ...shell('npm run build', { error: 'Exit code 2\nsrc/a.ts: bad type' }), hook_event_name: 'PostToolUseFailure' });
		await post(launch, { ...shell('rm -rf /', { error: 'The user does not want to run this.' }), hook_event_name: 'PostToolUseFailure' });
		expect(bot.ran.mock.calls.map(([command]) => command)).toEqual([
			{ command: 'npm test', exitCode: 0, output: 'ok\n\nslow' },
			{ command: 'grep x' },
			{ command: 'sleep 900', output: 'zzz' },
			{ command: 'npm run build', exitCode: 2, output: 'src/a.ts: bad type' },
		]);
	});

	it('that went to the background are told once they end', async () => {
		const { launch, bot } = listening();
		await post(launch, shell('npm run e2e', { tool_response: { backgroundTaskId: 'b7' } }));
		expect(bot.ran).not.toHaveBeenCalled();
		const done = '<task-notification><task-id>b7</task-id><summary>Command failed (exit code 3)</summary></task-notification>';
		await post(launch, prompt(done));
		await post(launch, prompt(done));
		expect(bot.ran.mock.calls).toEqual([[{ command: 'npm run e2e', exitCode: 3 }]]);
	});

	it('of the other programs are told with the end of a long output', async () => {
		const { launch, bot } = listening({ program: 'pi' });
		await post(launch, { hook_event_name: 'Command', command: 'cat log', exit_code: 1, output: `${'x'.repeat(5000)}the end` });
		await post(launch, { hook_event_name: 'Command', command: '', exit_code: 0 });
		await post(launch, { hook_event_name: 'Command', exit_code: 0 });
		expect(bot.ran).toHaveBeenCalledTimes(1);
		const [{ output, ...rest }] = bot.ran.mock.calls[0];
		expect(rest).toEqual({ command: 'cat log', exitCode: 1 });
		expect(output).toHaveLength(2000);
		expect(output!.endsWith('the end')).toBe(true);
	});
});

describe('a turn of Codex', () => {
	const own = '0199aaaa-0000-7000-8000-000000000001';
	const side = '0199aaaa-0000-7000-8000-000000000002';
	let home: string;

	const saved = (thread: string, mark = 'kucedr-chat-chat-1', more = ''): string => {
		const now = new Date();
		const folder = path.join(home, 'sessions', String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0'));
		mkdirSync(folder, { recursive: true });
		const file = path.join(folder, `rollout-2026-12-30T10-00-00-${thread}.jsonl`);
		appendFileSync(file, `${JSON.stringify({ type: 'session_meta', payload: { instructions: `You are Brunel. (${mark})` } })}${more}\n`);
		return file;
	};
	const write = (file: string, payload: object, at = Date.now()): void =>
		appendFileSync(file, `${JSON.stringify({ timestamp: new Date(at).toISOString(), type: 'event_msg', payload })}\n`);
	const notify = (launch: TerminalLaunch, thread: string, turn: string, more: object = {}): Promise<unknown> =>
		Promise.resolve(
			runners.get(launch.id)!(
				JSON.stringify({ type: 'agent-turn-complete', 'thread-id': thread, 'turn-id': turn, 'input-messages': ['Older', 'Fix the form'], 'last-assistant-message': 'Fixed.', ...more })
			)
		);

	beforeEach(() => {
		home = mkdtempSync(path.join(tmpdir(), 'codex-home-'));
		jest.useFakeTimers();
	});
	afterEach(() => {
		jest.useRealTimers();
		rmSync(home, { recursive: true, force: true });
	});

	it('ends with the last message of the chat own thread and not with that of a side thread', async () => {
		saved(own);
		const { launch, bot } = listening({ program: 'codex', home, startedAt: Date.now() - 5000 });
		await notify(launch, side, 't0', { 'last-assistant-message': 'Fix form bug' });
		expect(bot.ended).not.toHaveBeenCalled();
		await notify(launch, own, 't1');
		await notify(launch, own, 't1');
		expect(bot.ended).toHaveBeenCalledTimes(1);
		expect(bot.ended).toHaveBeenCalledWith(expect.objectContaining({ asked: 'Fix the form', reply: 'Fixed.', resume: own }));
	});

	it('is known by the task it was given while Codex has saved no session', async () => {
		const { launch, bot } = listening({ program: 'codex', home, startedAt: Date.now() - 5000, task: 'Fix the form' });
		await notify(launch, side, 't0', { 'input-messages': ['Write a title'] });
		await notify(launch, own, 't1');
		await notify(launch, side, 't2');
		expect(bot.ended.mock.calls.map(([turn]) => turn.resume)).toEqual([own]);
	});

	it('that ends without a reply has failed', async () => {
		saved(own);
		const { launch, bot } = listening({ program: 'codex', home, startedAt: Date.now() - 5000 });
		await notify(launch, own, 't1', { 'last-assistant-message': null });
		expect(bot.ended).toHaveBeenCalledWith(expect.objectContaining({ reply: '', error: 'Codex ended the turn without a reply.' }));
	});

	it('is followed in the session file from its start to an error it ends on', async () => {
		const file = saved(own);
		const { bot } = listening({ program: 'codex', home, startedAt: Date.now() - 5000 });
		const at = Date.now() + 10;
		write(file, { type: 'task_started' }, at);
		write(file, { type: 'item_completed', turn_id: 't1', item: { type: 'UserMessage', content: [{ text: `${BLANK}/review` }] } }, at + 1);
		write(file, { type: 'item_completed', turn_id: 't1', item: { type: 'CommandExecution', status: 'completed', command: ['/bin/zsh', '-lc', 'npm test'], exit_code: 1, aggregated_output: 'red' } }, at + 2);
		write(file, { type: 'item_completed', turn_id: 't1', item: { type: 'CommandExecution', status: 'declined', command: ['rm', '-rf', 'x'] } }, at + 3);
		await jest.advanceTimersByTimeAsync(1000);
		expect(bot.working).toHaveBeenCalledWith('/review', at, false, at + 1, own);
		expect(bot.ran.mock.calls).toEqual([[{ command: 'npm test', exitCode: 1, output: 'red' }]]);

		write(file, { type: 'task_complete', turn_id: 't0', last_agent_message: 'Compacted.' }, at + 4);
		write(file, { type: 'task_complete', turn_id: 't1', last_agent_message: null, error: { message: 'You hit your usage limit.' } }, at + 5);
		await jest.advanceTimersByTimeAsync(1000);
		expect(bot.ended.mock.calls).toEqual([[{ asked: '/review', reply: '', startedAt: at, endedAt: at + 5, resume: own, error: 'You hit your usage limit.' }]]);
	});

	it('tells an end once that the file and the notify program both tell', async () => {
		const file = saved(own);
		const { launch, bot } = listening({ program: 'codex', home, startedAt: Date.now() - 5000 });
		await jest.advanceTimersByTimeAsync(0);
		write(file, { type: 'item_completed', turn_id: 't1', item: { type: 'UserMessage', content: [{ text: 'Fix the form' }] } }, Date.now() + 1);
		write(file, { type: 'task_complete', turn_id: 't1', last_agent_message: 'Fixed.' }, Date.now() + 2);
		await notify(launch, own, 't1');
		await jest.advanceTimersByTimeAsync(2000);
		expect(bot.working).toHaveBeenCalledTimes(1);
		expect(bot.ended).toHaveBeenCalledTimes(1);
	});

	it('that the user stopped only rests', async () => {
		const file = saved(own);
		const { bot } = listening({ program: 'codex', home, startedAt: Date.now() - 5000 });
		write(file, { type: 'turn_aborted', turn_id: 't1' }, Date.now() + 1);
		await jest.advanceTimersByTimeAsync(1000);
		expect(bot.rested).toHaveBeenCalledTimes(1);
		expect(bot.ended).not.toHaveBeenCalled();
	});

	it('is not read any more once its program has gone', async () => {
		const file = saved(own);
		const { launch, bot } = listening({ program: 'codex', home, startedAt: Date.now() - 5000 });
		await jest.advanceTimersByTimeAsync(1000);
		runners.delete(launch.id);
		write(file, { type: 'turn_aborted', turn_id: 't1' }, Date.now() + 1);
		await jest.advanceTimersByTimeAsync(5000);
		expect(bot.rested).not.toHaveBeenCalled();
		expect(jest.getTimerCount()).toBe(0);
	});
});
