const invoke = jest.fn();
const on = jest.fn();
const removeListener = jest.fn();
const sendSync = jest.fn();

jest.mock('electron', () => ({
	ipcRenderer: { invoke, on, removeListener, sendSync },
}));

import { agent } from '../../../../src/preload/agent';
import { AgentChannels } from '../../../../src/shared/ipc_channels_definitions';

beforeEach(() => {
	invoke.mockReset();
	on.mockReset();
	removeListener.mockReset();
	invoke.mockResolvedValue({ success: true, data: { text: 'response' } });
});

it('forwards the terminal event from the result when invoke finishes before streamed delivery', async () => {
	const finished = { type: 'run_finished', agentId: 'main', runId: 'reply-run', stopReason: 'end_turn', outputChars: 5 };
	const callback = jest.fn();
	invoke.mockResolvedValue({ success: true, data: { text: 'reply', finished } });
	await expect(agent.send('Hello', { runId: 'reply-run' }, callback)).resolves.toBe('reply');
	expect(callback).toHaveBeenCalledTimes(1);
	expect(callback).toHaveBeenCalledWith(finished);
	expect(removeListener).toHaveBeenCalledWith(AgentChannels.response, on.mock.calls[0][1]);
	on.mock.calls[0][1]({}, finished);
	expect(callback).toHaveBeenCalledTimes(1);
});

it('delivers a streamed terminal event once even when it is also included in the invoke result', async () => {
	const finished = { type: 'run_finished', agentId: 'main', runId: 'reply-run', stopReason: 'end_turn', outputChars: 5 };
	const callback = jest.fn();
	invoke.mockImplementation(async () => {
		const listener = on.mock.calls[0][1];
		listener({}, { ...finished, runId: 'unrelated-run' });
		listener({}, finished);
		listener({}, finished);
		return { success: true, data: { text: 'reply', finished } };
	});
	await expect(agent.send('Hello', { runId: 'reply-run' }, callback)).resolves.toBe('reply');
	expect(callback).toHaveBeenCalledTimes(1);
	expect(callback).toHaveBeenCalledWith(finished);
});

it('does not let another agent terminal event suppress the main completion fallback', async () => {
	const finished = {
		type: 'run_finished',
		agentId: 'main',
		runId: 'reply-run',
		stopReason: 'end_turn',
		outputChars: 5,
	};
	const childFinished = { ...finished, agentId: 'child', stopReason: 'error' };
	const callback = jest.fn();
	invoke.mockImplementation(async () => {
		on.mock.calls[0][1]({}, childFinished);
		return { success: true, data: { text: 'reply', finished } };
	});
	await expect(agent.send('Hello', { runId: 'reply-run' }, callback)).resolves.toBe('reply');
	expect(callback.mock.calls).toEqual([[childFinished], [finished]]);
});

it.each(['cancelled', 'timeout', 'error'])('preserves a %s terminal result with partial text', async (stopReason) => {
	const finished = { type: 'run_finished', agentId: 'main', runId: 'reply-run', stopReason, outputChars: 7 };
	const callback = jest.fn();
	invoke.mockResolvedValue({ success: true, data: { text: 'partial', finished } });
	await expect(agent.send('Hello', { runId: 'reply-run' }, callback)).resolves.toBe('partial');
	expect(callback).toHaveBeenCalledTimes(1);
	expect(callback).toHaveBeenCalledWith(finished);
});

it('resolves a queued cancellation without waiting for an event that was never emitted', async () => {
	const callback = jest.fn();
	invoke.mockResolvedValue({ success: true, data: { text: '' } });
	await expect(agent.send('Hello', { runId: 'queued-run' }, callback)).resolves.toBe('');
	expect(callback).not.toHaveBeenCalled();
	expect(removeListener).toHaveBeenCalledTimes(1);
});

it('removes the event listener when the invoke fails without fabricating a completion', async () => {
	const callback = jest.fn();
	invoke.mockResolvedValue({ success: false, error: { message: 'Request failed' } });
	await expect(agent.send('Hello', { runId: 'failed-run' }, callback)).rejects.toThrow('Request failed');
	expect(callback).not.toHaveBeenCalled();
	expect(removeListener).toHaveBeenCalledTimes(1);
});

it('forwards trimmed reply context without modifying slash commands', async () => {
	await agent.send('/skill writer Expand this', {
		runId: 'reply-run',
		replyTo: '  Earlier assistant message\nwith details  ',
	});
	expect(invoke).toHaveBeenCalledWith(AgentChannels.send, '/skill writer Expand this', {
		runId: 'reply-run',
		replyTo: 'Earlier assistant message\nwith details',
	});
});

it('omits empty reply context', async () => {
	await agent.send('Hello', { runId: 'plain-run', replyTo: ' \n ' });
	expect(invoke).toHaveBeenCalledWith(AgentChannels.send, 'Hello', {
		runId: 'plain-run',
	});
});

it('opens the chat history folder through the dedicated agent channel', async () => {
	await agent.openSessionsFolder();
	expect(invoke).toHaveBeenCalledWith(AgentChannels.openSessionsFolder);
});

it('opens a specific session folder through the dedicated agent channel', async () => {
	await agent.openSessionFolder(' session-1 ');
	expect(invoke).toHaveBeenCalledWith(AgentChannels.openSessionFolder, 'session-1');
});

it('reveals a Workspace entry through its dedicated channel', async () => {
	await agent.revealWorkspaceEntry('Notes/plan.md');
	expect(invoke).toHaveBeenCalledWith(AgentChannels.revealWorkspaceEntry, 'Notes/plan.md');
	expect(() => agent.revealWorkspaceEntry('')).toThrow('Invalid workspace entry path.');
});

it('names a Workspace entry to the last space of its name', async () => {
	const name = ' plan.md ';
	const calls: [() => Promise<unknown>, string, ...unknown[]][] = [
		[() => agent.readWorkspaceFile(name), AgentChannels.readWorkspaceFile, name, undefined],
		[() => agent.readPromptFile(name), AgentChannels.readPromptFile, name],
		[() => agent.readWorkspaceAsset(name), AgentChannels.readWorkspaceAsset, name],
		[() => agent.writeWorkspaceFile(name, 'x'), AgentChannels.writeWorkspaceFile, name, 'x', undefined],
		[() => agent.writeWorkspaceMarkdown(name, 'x'), AgentChannels.writeWorkspaceMarkdown, name, 'x'],
		[() => agent.importWorkspaceAsset(name, 'a.png', new Uint8Array()), AgentChannels.importWorkspaceAsset, name, 'a.png', new Uint8Array()],
		[() => agent.cleanWorkspaceAssets(name), AgentChannels.cleanWorkspaceAssets, name],
		[() => agent.createWorkspaceFile(name, 'a.md'), AgentChannels.createWorkspaceFile, name, 'a.md'],
		[() => agent.createWorkspaceDirectory(name, 'a'), AgentChannels.createWorkspaceDirectory, name, 'a'],
		[() => agent.duplicateWorkspaceFile(name), AgentChannels.duplicateWorkspaceFile, name],
		[() => agent.archiveWorkspaceEntry(name, 'compress'), AgentChannels.archiveWorkspaceEntry, name, 'compress'],
		[() => agent.importWorkspaceEntries(name, ['/a']), AgentChannels.importWorkspaceEntries, name, ['/a']],
		[() => agent.transferWorkspaceEntry(name, 'shop', 'move'), AgentChannels.transferWorkspaceEntry, name, 'shop', 'move', undefined],
		[() => agent.moveWorkspaceEntry(name, name), AgentChannels.moveWorkspaceEntry, name, name],
		[() => agent.renameWorkspaceEntry(name, 'b.md'), AgentChannels.renameWorkspaceEntry, name, 'b.md'],
		[() => agent.revealWorkspaceEntry(name), AgentChannels.revealWorkspaceEntry, name],
		[() => agent.deleteWorkspaceFile(name), AgentChannels.deleteWorkspaceFile, name],
		[() => agent.deleteWorkspaceDirectory(name), AgentChannels.deleteWorkspaceDirectory, name],
	];
	for (const [ask, ...told] of calls) {
		await ask();
		expect(invoke).toHaveBeenLastCalledWith(...told);
	}
});

it('validates and forwards a compact-session request', async () => {
	await agent.compactSession(' session-1 ');
	expect(invoke).toHaveBeenCalledWith(AgentChannels.compactSession, 'session-1');
	expect(() => agent.compactSession(' ')).toThrow('Invalid assistant session id.');
});

it('queries and cancels background Knowledge indexing through typed channels', async () => {
	await agent.ragGetStatus();
	await agent.ragCancelIndex();
	expect(invoke).toHaveBeenCalledWith(AgentChannels.ragGetStatus);
	expect(invoke).toHaveBeenCalledWith(AgentChannels.ragCancelIndex);
});

it('forwards instant reasoning effort to the main process', async () => {
	await agent.send('Hello', { runId: 'instant-run', effort: 'instant' });
	expect(invoke).toHaveBeenCalledWith(AgentChannels.send, 'Hello', expect.objectContaining({ effort: 'instant' }));
});

it('keeps the indentation of the first of several lines of a message, and nothing else around it', async () => {
	await agent.followUp('run', { id: 'f', text: ' \n\tif (open)\n\t\tclose();\n\n' });
	await agent.followUp('run', { id: 'g', text: '  go on ' });
	await agent.editUserMessage('chat', 0, '\n    first\n    second\n');
	await agent.editUserMessage('chat', 0, '\n  /plan\nthe week ');
	expect(invoke.mock.calls).toEqual([
		[AgentChannels.followUp, 'run', { id: 'f', text: '\tif (open)\n\t\tclose();' }],
		[AgentChannels.followUp, 'run', { id: 'g', text: 'go on' }],
		[AgentChannels.editUserMessage, 'chat', 0, '    first\n    second'],
		[AgentChannels.editUserMessage, 'chat', 0, '/plan\nthe week'],
	]);
	expect(() => agent.followUp('run', { id: 'f', text: ' \n ' })).toThrow('Invalid follow-up.');
	expect(() => agent.editUserMessage('chat', 0, ' \n ')).toThrow('Invalid user message content.');
});

it('waits for the last words of a page that closes to be saved, and takes only a clear yes for saved', () => {
	sendSync.mockReturnValueOnce(true).mockReturnValueOnce(undefined);
	expect(agent.leaveWorkspaceFile(' a.md', 'new', 'old', 'shop')).toBe(true);
	expect(agent.leaveWorkspaceFile('a.md', 'new', 'old')).toBe(false);
	expect(sendSync.mock.calls[0]).toEqual([AgentChannels.leaveWorkspaceFile, ' a.md', 'new', 'old', 'shop']);
	expect(invoke).not.toHaveBeenCalled();
});
