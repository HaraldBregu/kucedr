import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChatAnonymous } from '../../../src/renderer/src/pages/home/Anonymous';
import { Folder } from '../../../src/renderer/src/pages/home/components/Folder';
import type { ChatLink } from '../../../src/renderer/src/pages/home/components/links';
import { readDraft } from '../../../src/renderer/src/pages/home/draft/read';
import { saveDraft } from '../../../src/renderer/src/pages/home/draft/save';
import { usePanelHidden } from '../../../src/renderer/src/pages/home/panel/hidden';
import { ChatLinks } from '../../../src/renderer/src/pages/home/panel/Links';
import { flush } from './flush';

jest.mock('../../../src/renderer/src/pages/library/Preview', () => ({ LibraryPreview: () => null }));

const app = { unfurlUrl: jest.fn(), getAnonymousMode: jest.fn(), setAnonymousMode: jest.fn() };
const agent = { getFolder: jest.fn(), openFolder: jest.fn(), holdPromptFiles: jest.fn() };
let changed = (): void => undefined;
let made = 0;
const web = (more: Partial<Extract<ChatLink, { kind: 'web' }>> = {}): ChatLink => {
	const url = `https://site-${(made += 1)}.example/`;
	return { kind: 'web', key: url, url, site: new URL(url).host, title: 'A page', ...more };
};

beforeEach(() => {
	localStorage.clear();
	for (const mock of [...Object.values(app), ...Object.values(agent)]) mock.mockReset().mockResolvedValue(undefined);
	app.unfurlUrl.mockResolvedValue({ title: ' Real title ', description: '' });
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	Object.defineProperty(window, 'app', { configurable: true, value: app });
	Object.defineProperty(window, 'workspaces', { configurable: true, value: { onChanged: () => () => undefined } });
	Object.defineProperty(window, 'agent', {
		configurable: true,
		value: {
			...agent,
			onSessionsChanged: (listener: () => void) => {
				changed = listener;
				return () => undefined;
			},
		},
	});
});

describe('the links of a chat', () => {
	const list = (links: ChatLink[], more: Partial<Parameters<typeof ChatLinks>[0]> = {}) => <ChatLinks links={links} previews={false} busy={false} onPreviews={jest.fn()} onOpen={jest.fn()} {...more} />;

	it('reach no site before the user asks for previews', async () => {
		const onPreviews = jest.fn();
		render(list([web()], { onPreviews }));
		await flush();
		expect(app.unfurlUrl).not.toHaveBeenCalled();
		await userEvent.click(screen.getByRole('button', { name: 'chat.sources.loadPreviews' }));
		expect(onPreviews).toHaveBeenCalledTimes(1);
	});

	it('never reach, on the normal network, a site opened through Tor, a proxy or the VPN, nor one only a tool named', async () => {
		const plain = web();
		const hidden = [web({ route: 'tor' }), web({ route: 'proxy' }), web({ route: 'vpn' }), web({ tool: true })];
		const { unmount } = render(list([plain, ...hidden], { previews: true }));
		await flush();
		expect(app.unfurlUrl.mock.calls).toEqual([[plain.kind === 'web' && plain.url]]);
		expect(screen.getByText('Real title')).toBeInTheDocument();
		unmount();
		render(list(hidden));
		expect(screen.queryByRole('button', { name: 'chat.sources.loadPreviews' })).not.toBeInTheDocument();
	});

	it('wait with previews until the reply is there, and try one again that failed', async () => {
		const link = web();
		app.unfurlUrl.mockRejectedValueOnce(new Error('offline'));
		const { rerender, unmount } = render(list([link], { previews: true, busy: true }));
		await flush();
		expect(app.unfurlUrl).not.toHaveBeenCalled();
		rerender(list([link], { previews: true }));
		await flush();
		expect(screen.getByText('A page')).toBeInTheDocument();
		unmount();
		render(list([link], { previews: true }));
		await flush();
		expect(screen.getByText('Real title')).toBeInTheDocument();
	});

	it('are listed by kind and opened with a click', async () => {
		const onOpen = jest.fn();
		const file: ChatLink = { kind: 'file', key: 'f', path: 'src/app.ts', name: 'app.ts', parent: 'src' };
		const asset: ChatLink = { kind: 'asset', key: 'a', path: '/lib/a.png', name: 'a.png', parent: 'lib' };
		render(list([asset, file], { onOpen }));
		expect(screen.getByText('chat.panel.items')).toBeInTheDocument();
		expect(screen.getByText('chat.panel.library')).toBeInTheDocument();
		expect(screen.queryByText('chat.panel.links')).not.toBeInTheDocument();
		await userEvent.click(screen.getByText('app.ts'));
		await userEvent.click(screen.getByText('a.png'));
		expect(onOpen.mock.calls).toEqual([[file], [asset]]);
	});
});

describe('the panel', () => {
	const hook = (fold = false) => renderHook((props: { fold: boolean }) => usePanelHidden(props.fold), { initialProps: { fold } });

	it('folds beside another one and comes back', () => {
		const { result, rerender } = hook();
		rerender({ fold: true });
		expect(result.current.hidden).toBe(true);
		expect(localStorage.getItem('chat-panel-hidden')).toBeNull();
		rerender({ fold: false });
		expect(result.current.hidden).toBe(false);
	});

	it('stays as the user put it', () => {
		const { result, rerender } = hook(true);
		expect(result.current.hidden).toBe(true);
		act(() => result.current.toggle());
		expect(result.current.hidden).toBe(false);
		act(() => result.current.toggle());
		rerender({ fold: false });
		expect(result.current.hidden).toBe(true);
		expect(hook().result.current.hidden).toBe(true);
	});
});

describe('anonymous mode of a chat', () => {
	const button = (): HTMLElement => screen.getByRole('button', { name: 'navigationBar.anonymous.title' });
	const onDisk = (): string => JSON.stringify({ ...localStorage });

	it('takes what was typed off the disk, and puts it back when switched off', async () => {
		app.getAnonymousMode.mockResolvedValue(false);
		saveDraft('anonymous-1', 'my secret');
		render(<ChatAnonymous sessionId="anonymous-1" empty />);
		await flush();
		expect(onDisk()).toContain('my secret');
		await userEvent.click(button());
		expect(app.setAnonymousMode.mock.calls).toEqual([['anonymous-1', true]]);
		expect(onDisk()).not.toContain('my secret');
		expect(readDraft('anonymous-1')).toBe('my secret');
		await userEvent.click(button());
		expect(app.setAnonymousMode).toHaveBeenLastCalledWith('anonymous-1', false);
		expect(onDisk()).toContain('my secret');
	});

	it('is not shown as on when it could not be switched on', async () => {
		app.getAnonymousMode.mockResolvedValue(false);
		app.setAnonymousMode.mockRejectedValue(new Error('no'));
		saveDraft('anonymous-2', 'no secret');
		render(<ChatAnonymous sessionId="anonymous-2" empty />);
		await flush();
		await userEvent.click(button());
		await waitFor(() => expect(button()).toHaveAttribute('aria-pressed', 'false'));
		expect(onDisk()).toContain('no secret');
	});

	it('can be switched on only before the first message', async () => {
		app.getAnonymousMode.mockImplementation(async (id: string) => id === 'anonymous-3');
		const { rerender } = render(<ChatAnonymous sessionId="plain" empty={false} />);
		await flush();
		expect(screen.queryByRole('button')).not.toBeInTheDocument();
		rerender(<ChatAnonymous sessionId="anonymous-3" empty={false} />);
		await flush();
		expect(button()).toHaveAttribute('aria-pressed', 'true');
		saveDraft('anonymous-3', 'my secret');
		expect(readDraft('anonymous-3')).toBe('my secret');
		expect(onDisk()).not.toContain('my secret');
	});

	it('is not shown for the chat that was opened since', async () => {
		let tell: (anonymous: boolean) => void = () => undefined;
		app.getAnonymousMode.mockImplementationOnce(() => new Promise((resolve) => (tell = resolve))).mockResolvedValue(false);
		const { rerender } = render(<ChatAnonymous sessionId="anonymous-4" empty />);
		rerender(<ChatAnonymous sessionId="plain" empty />);
		await flush();
		tell(true);
		await flush();
		expect(button()).toHaveAttribute('aria-pressed', 'false');
	});
});

describe('the folder of a chat', () => {
	it('is named and opened, and follows the chat', async () => {
		agent.getFolder.mockResolvedValue('/work/site');
		render(<Folder sessionId="chat" />);
		const button = await screen.findByRole('button', { name: /\/work\/site$/ });
		agent.openFolder.mockRejectedValueOnce(new Error('The folder is gone.'));
		await userEvent.click(button);
		expect(agent.openFolder.mock.calls).toEqual([['chat']]);
		expect(await screen.findByRole('alert')).toHaveTextContent('The folder is gone.');
		agent.getFolder.mockResolvedValue('/work/other');
		await act(async () => changed());
		expect(screen.getByRole('button', { name: /\/work\/other$/ })).toBeInTheDocument();
		agent.getFolder.mockRejectedValue(new Error('no chat'));
		await act(async () => changed());
		expect(screen.queryByRole('button')).not.toBeInTheDocument();
	});
});
