const invoke = jest.fn();
const on = jest.fn();
const removeListener = jest.fn();

jest.mock('electron', () => ({
	ipcRenderer: { invoke, on, removeListener },
}));

import { coding } from '../../../../src/preload/coding';
import { CodingChannels } from '../../../../src/shared/ipc_channels_definitions';

beforeEach(() => {
	jest.clearAllMocks();
	invoke.mockResolvedValue({
		success: true,
		data: { projectId: 'project-1', sessionId: 'session-1', output: 'reply' },
	});
});

it('validates settings before forwarding them to main', () => {
	expect(() =>
		coding.saveSettings({
			runtime: 'pi',
			providerId: '',
			modelId: 'model',
			thinkingLevel: 'medium',
			toolMode: 'read-only',
		} as never)
	).toThrow('Invalid coding settings.');
});

it('hears a sign-in only while it goes on', async () => {
	let end!: (value: object) => void;
	invoke.mockReturnValue(new Promise((resolve) => (end = resolve)));
	const heard = jest.fn();
	const done = coding.connect(heard, 'claude');
	expect(invoke).toHaveBeenCalledWith(CodingChannels.connect, 'claude');
	const [channel, listener] = on.mock.calls[0];
	expect(channel).toBe(CodingChannels.authEvent);
	listener({}, { type: 'progress', message: 'Waiting' });
	expect(heard).toHaveBeenCalledWith({ type: 'progress', message: 'Waiting' });
	expect(removeListener).not.toHaveBeenCalled();
	end({ success: false, error: { name: 'Error', message: 'Denied' } });
	await expect(done).rejects.toThrow('Denied');
	expect(removeListener).toHaveBeenCalledWith(CodingChannels.authEvent, listener);
});

it('passes on only a clear yes to what an agent asks', async () => {
	await coding.respondActivity('q1', 'yes' as never);
	await coding.respondActivity('q2', true);
	expect(invoke.mock.calls).toEqual([
		[CodingChannels.activityRespond, 'q1', false],
		[CodingChannels.activityRespond, 'q2', true],
	]);
});

it('hears which agent was signed in to until it stops listening', () => {
	const heard = jest.fn();
	const stop = coding.onAccountChanged(heard);
	const [channel, listener] = on.mock.calls[0];
	expect(channel).toBe(CodingChannels.accountChanged);
	listener({}, 'codex');
	expect(heard.mock.calls).toEqual([['codex']]);
	stop();
	expect(removeListener).toHaveBeenCalledWith(channel, listener);
});
