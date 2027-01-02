import { act, renderHook, waitFor } from '@testing-library/react';
import { moveDraftAttachments } from '../../../src/renderer/src/pages/home/attachments/move';
import { useAttachments } from '../../../src/renderer/src/pages/home/hooks/useAttachments';
import { active } from '../../../src/renderer/src/spaces/active';

function deferred<T>(): {
	promise: Promise<T>;
	resolve: (value: T) => void;
	reject: (error: Error) => void;
} {
	let resolve = (_value: T): void => {};
	let reject = (_error: Error): void => {};
	const promise = new Promise<T>((done, fail) => {
		resolve = done;
		reject = fail;
	});
	return { promise, resolve, reject };
}

const savePromptFile = jest.fn();
const readPromptFile = jest.fn();
const libraryFile = {
	name: 'notes.md',
	path: '/library/notes.md',
	relativePath: 'notes.md',
	size: 3,
	modifiedAt: '2026-12-17T00:00:00.000Z',
};
const pasted = { path: '/attachments/pasted.png', name: 'pasted.png', mimeType: 'image/png' };
const library = { path: '/library/notes.md', name: 'notes.md', mimeType: 'text/markdown' };

function drafts(): unknown {
	return JSON.parse(localStorage.getItem('kucedr-prompt-attachments') ?? '{}');
}

function open(sessionId: string) {
	return renderHook((props: { sessionId: string }) => useAttachments(props), {
		initialProps: { sessionId },
	});
}

function names(hook: ReturnType<typeof open>): string[] {
	return hook.result.current.attachments.map((attachment) => attachment.file.name);
}

async function settle(): Promise<void> {
	await act(async () => {
		await new Promise((done) => setTimeout(done, 0));
	});
}

async function paste(hook: ReturnType<typeof open>, sessionId: string): Promise<void> {
	await settle();
	const file = new File(['png'], 'pasted.png', { type: 'image/png' });
	Object.defineProperty(file, 'arrayBuffer', { value: async () => new ArrayBuffer(3) });
	act(() => hook.result.current.add([file]));
	await waitFor(() =>
		expect(savePromptFile).toHaveBeenCalledWith('pasted.png', expect.any(Uint8Array), sessionId)
	);
}

async function sentFiles(hook: ReturnType<typeof open>): Promise<unknown> {
	const handleSubmit = jest.fn().mockResolvedValue(true);
	await act(() => hook.result.current.send({ isLoading: false, input: 'hello', handleSubmit }));
	return handleSubmit.mock.calls[0][0];
}

beforeEach(() => {
	localStorage.clear();
	active.id = 'default';
	savePromptFile.mockReset();
	readPromptFile.mockReset();
	readPromptFile.mockResolvedValue(new Uint8Array([1, 2, 3]));
	Object.defineProperty(window, 'app', {
		configurable: true,
		value: { getPathForFile: () => '' },
	});
	Object.defineProperty(window, 'agent', {
		configurable: true,
		value: {
			getPromptInputCapabilities: jest.fn(() => new Promise(() => undefined)),
			readPromptFile,
			savePromptFile,
			dropPromptFile: jest.fn().mockResolvedValue(undefined),
		},
	});
});

it('keeps an upload saved after a chat switch in the chat it was added to', async () => {
	const saved = deferred<string>();
	savePromptFile.mockReturnValue(saved.promise);
	const hook = open('chat-a');
	await paste(hook, 'chat-a');

	hook.rerender({ sessionId: 'chat-b' });
	await settle();
	saved.resolve(pasted.path);
	await settle();

	expect(names(hook)).toEqual([]);
	expect(drafts()).toEqual({ 'chat-a': [pasted] });
	expect(await sentFiles(hook)).toEqual([]);
	expect(drafts()).toEqual({ 'chat-a': [pasted] });

	hook.rerender({ sessionId: 'chat-a' });
	await settle();
	expect(names(hook)).toEqual(['pasted.png']);
	expect(drafts()).toEqual({ 'chat-a': [pasted] });
});

it('keeps a Library file read after a chat switch in the chat it was added to', async () => {
	const read = deferred<Uint8Array>();
	readPromptFile.mockReturnValueOnce(read.promise);
	const hook = open('chat-a');
	await settle();
	let adding = Promise.resolve();
	act(() => {
		adding = hook.result.current.addLibrary([libraryFile]);
	});

	hook.rerender({ sessionId: 'chat-b' });
	await settle();
	read.resolve(new Uint8Array([1, 2, 3]));
	await act(() => adding);
	await settle();

	expect(names(hook)).toEqual([]);
	expect(hook.result.current.error).toBeNull();
	expect(drafts()).toEqual({ 'chat-a': [library] });
	expect(await sentFiles(hook)).toEqual([]);

	hook.rerender({ sessionId: 'chat-a' });
	await settle();
	expect(names(hook)).toEqual(['notes.md']);
	expect(drafts()).toEqual({ 'chat-a': [library] });
});

it('does not show a Library read that failed after a chat switch in the other chat', async () => {
	const read = deferred<Uint8Array>();
	readPromptFile.mockReturnValueOnce(read.promise);
	const hook = open('chat-a');
	await settle();
	let adding = Promise.resolve();
	act(() => {
		adding = hook.result.current.addLibrary([libraryFile]);
	});

	hook.rerender({ sessionId: 'chat-b' });
	await settle();
	read.reject(new Error('gone'));
	await act(() => adding);

	expect(hook.result.current.error).toBeNull();
	expect(names(hook)).toEqual([]);
});

it('still shows a failed Library read in the chat it was started in', async () => {
	readPromptFile.mockRejectedValueOnce(new Error('gone'));
	const hook = open('chat-a');
	await settle();
	await act(() => hook.result.current.addLibrary([libraryFile]));

	expect(hook.result.current.error).toBe('Could not attach Library files. Please try again.');
});

it('shows an upload once when its chat is open again before it is saved', async () => {
	const saved = deferred<string>();
	savePromptFile.mockReturnValue(saved.promise);
	const hook = open('chat-a');
	await paste(hook, 'chat-a');

	hook.rerender({ sessionId: 'chat-b' });
	await settle();
	hook.rerender({ sessionId: 'chat-a' });
	await settle();
	saved.resolve(pasted.path);
	await settle();

	expect(names(hook)).toEqual(['pasted.png']);
	expect(drafts()).toEqual({ 'chat-a': [pasted] });
});

it('keeps an upload saved while a new chat gets its id', async () => {
	const saved = deferred<string>();
	savePromptFile.mockReturnValue(saved.promise);
	const hook = open('home');
	await paste(hook, 'home');

	moveDraftAttachments('home', 'chat-real');
	saved.resolve(pasted.path);
	await settle();
	hook.rerender({ sessionId: 'chat-real' });
	await settle();

	expect(names(hook)).toEqual(['pasted.png']);
	expect(drafts()).toEqual({ 'chat-real': [pasted] });
});

it('keeps an upload saved after a new chat got its id', async () => {
	const saved = deferred<string>();
	savePromptFile.mockReturnValue(saved.promise);
	const hook = open('home');
	await paste(hook, 'home');

	moveDraftAttachments('home', 'chat-real');
	hook.rerender({ sessionId: 'chat-real' });
	await settle();
	saved.resolve(pasted.path);
	await settle();

	expect(names(hook)).toEqual(['pasted.png']);
	expect(drafts()).toEqual({ 'chat-real': [pasted] });
});

it('does not send a later new chat the upload of one that got its id', async () => {
	moveDraftAttachments('home', 'chat-real');
	const saved = deferred<string>();
	savePromptFile.mockReturnValue(saved.promise);
	const hook = open('home');
	await paste(hook, 'home');

	hook.rerender({ sessionId: 'chat-b' });
	await settle();
	saved.resolve(pasted.path);
	await settle();

	expect(drafts()).toEqual({ home: [pasted] });
});

it.each(['', 'With this'])('does not stop the reply for files sent with %j, but tells that they wait for its end', async (input) => {
	const hook = open('first');
	await settle();
	await act(() => hook.result.current.addLibrary([libraryFile]));
	const handleSubmit = jest.fn().mockResolvedValue(true);
	await act(() => hook.result.current.send({ isLoading: true, input, handleSubmit }));
	expect(handleSubmit).not.toHaveBeenCalled();
	expect(hook.result.current.error).toBeTruthy();
	expect(names(hook)).toEqual(['notes.md']);
	act(() => hook.result.current.remove(hook.result.current.attachments[0].id));
	await act(() => hook.result.current.send({ isLoading: true, input, handleSubmit }));
	expect(handleSubmit.mock.calls).toEqual([[]]);
});

it('gives the files of a refused message back to its chat, on screen only while that chat is open', async () => {
	const hook = open('first');
	readPromptFile.mockResolvedValue(new Uint8Array([1]));
	savePromptFile.mockResolvedValue('/attachments/pasted.png');
	await paste(hook, 'first');
	await waitFor(() => expect(drafts()).toEqual({ first: [pasted] }));
	const refused = (shown: boolean) => jest.fn(async (_files: File[], onUnsent: (shown: boolean) => void) => {
		onUnsent(shown);
		return false;
	});

	await act(() => hook.result.current.send({ isLoading: false, input: 'hello', handleSubmit: refused(true) }));
	expect(names(hook)).toEqual(['pasted.png']);
	expect(drafts()).toEqual({ first: [pasted] });

	const answer = deferred<void>();
	const later = jest.fn(async (_files: File[], onUnsent: (shown: boolean) => void) => {
		await answer.promise;
		onUnsent(false);
		return false;
	});
	let sending!: Promise<unknown>;
	act(() => void (sending = hook.result.current.send({ isLoading: false, input: 'hello', handleSubmit: later })));
	hook.rerender({ sessionId: 'second' });
	await settle();
	await act(async () => {
		answer.resolve();
		await sending;
	});
	expect(names(hook)).toEqual([]);
	expect(drafts()).toEqual({ first: [pasted] });
});

it('gives the files of a refused message back to the page opened since, and to the workspace they were sent in', async () => {
	let refuse: (shown: boolean) => void = () => undefined;
	const first = open('chat-a');
	await settle();
	await act(() => first.result.current.addLibrary([libraryFile]));
	act(() => void first.result.current.send({ isLoading: false, input: 'hello', handleSubmit: (_files, onUnsent) => new Promise(() => (refuse = onUnsent!)) }));
	first.unmount();
	const second = open('chat-a');
	await settle();
	expect(names(second)).toEqual([]);
	act(() => refuse(true));
	expect(names(second)).toEqual(['notes.md']);
	second.unmount();

	localStorage.setItem('kucedr-prompt-attachments', JSON.stringify({ 'chat-a': [pasted] }));
	active.id = 'work';
	act(() => refuse(false));
	expect(Object.keys(localStorage)).toEqual(['kucedr-prompt-attachments']);
	expect(drafts()).toEqual({ 'chat-a': [pasted, library] });
});
