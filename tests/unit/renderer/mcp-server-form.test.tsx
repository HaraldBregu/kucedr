import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../../../resources/i18n/en/main.json';
import { McpServerForm } from '../../../src/renderer/src/pages/settings/pages/mcp/components/McpServerForm';
import type { McpData } from '../../../src/shared/mcp_types';
import { routed } from './routed';

const onSubmit = jest.fn();
const local = {
	type: 'stdio',
	name: 'Files',
	command: 'node',
	args: ['server.mjs', '/My Documents'],
	env: { API_KEY: '', MODE: 'fast' },
	enabled: false,
	created_at: '2026-12-01T00:00:00.000Z',
} as McpData;
const remote = {
	type: 'http',
	name: 'Docs',
	url: 'https://docs.example/mcp',
	hints: { token: '****1234', client_secret: '****9876' },
	enabled: true,
	created_at: '2026-12-01T00:00:00.000Z',
} as McpData;
const sent = (): McpData & Record<string, unknown> => onSubmit.mock.lastCall[1];
const saved = (): Promise<void> => waitFor(() => expect(onSubmit).toHaveBeenCalled());
const showLocal = (): ReturnType<typeof routed>['router'] => {
	const { router, view } = routed('/settings/mcp/files', <McpServerForm initial={{ id: 'files', entry: local }} onSubmit={onSubmit} />);
	render(view);
	return router;
};

beforeAll(async () => {
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});

beforeEach(() => {
	onSubmit.mockReset().mockResolvedValue(undefined);
	Object.assign(window, { mcp: { oauthStatus: jest.fn().mockResolvedValue({ authenticated: false }) }, app: {} });
});

describe('a local server', () => {
	it('is not saved while its command is still being typed', async () => {
		const user = userEvent.setup();
		render(<McpServerForm onSubmit={onSubmit} />);
		await user.click(screen.getByRole('combobox', { name: 'Type' }));
		await user.click(await screen.findByRole('option', { name: 'Local (command)' }));
		await user.type(screen.getByLabelText('ID'), 'Files');
		await user.type(screen.getByLabelText('Command'), 'npx');
		await user.type(screen.getByLabelText('Arguments (optional)'), '-y  server /tmp');
		await act(() => new Promise((resolve) => setTimeout(resolve, 600)));
		expect(onSubmit).not.toHaveBeenCalled();
		await user.click(document.body);
		await saved();
		expect(onSubmit).toHaveBeenCalledTimes(1);
		expect(onSubmit.mock.lastCall[0]).toBe('files');
		expect(sent()).toMatchObject({ type: 'stdio', command: 'npx', args: ['-y', 'server', '/tmp'], enabled: false });
	});

	it('keeps an argument with a space, its saved values and its switch when only its name changes', async () => {
		showLocal();
		fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'My files' } });
		await saved();
		expect(sent()).toMatchObject({ name: 'My files', args: ['server.mjs', '/My Documents'], env: { API_KEY: '', MODE: 'fast' }, enabled: false, created_at: '2026-12-01T00:00:00.000Z' });
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});

	it('asks before a changed command clears its saved values, and goes back when left', async () => {
		const user = userEvent.setup();
		showLocal();
		await user.clear(screen.getByLabelText('Command'));
		await user.type(screen.getByLabelText('Command'), 'bun');
		await user.click(document.body);
		const dialog = await screen.findByRole('dialog', { name: 'Clear the saved environment values?' });
		expect(onSubmit).not.toHaveBeenCalled();
		await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
		await waitFor(() => expect(screen.getByLabelText('Command')).toHaveValue('node'));

		await user.clear(screen.getByLabelText('Command'));
		await user.type(screen.getByLabelText('Command'), 'bun');
		await user.click(document.body);
		await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Save and clear' }));
		await waitFor(() => expect(onSubmit.mock.calls.some(([, entry]) => entry.command === 'bun')).toBe(true));
	});

	it('asks nothing once the hidden value is typed again', async () => {
		const user = userEvent.setup();
		showLocal();
		await user.type(screen.getAllByLabelText('Value')[0], 'new-key');
		await user.clear(screen.getByLabelText('Command'));
		await user.type(screen.getByLabelText('Command'), 'bun');
		await user.click(document.body);
		await saved();
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(sent()).toMatchObject({ command: 'bun', env: { API_KEY: 'new-key', MODE: 'fast' } });
	});

	it('asks about its saved values before the page closes on a command still being typed, and stores the change then', async () => {
		const user = userEvent.setup();
		const router = showLocal();
		await user.clear(screen.getByLabelText('Command'));
		await user.type(screen.getByLabelText('Command'), 'bun');
		await act(() => router.navigate('/home'));
		const dialog = await screen.findByRole('dialog', { name: 'Clear the saved environment values?' });
		expect(screen.queryByText('Elsewhere')).not.toBeInTheDocument();
		expect(onSubmit).not.toHaveBeenCalled();
		await user.click(within(dialog).getByRole('button', { name: 'Save and clear' }));
		expect(await screen.findByText('Elsewhere')).toBeInTheDocument();
		expect(onSubmit).toHaveBeenCalledTimes(1);
		expect(sent()).toMatchObject({ command: 'bun', env: { API_KEY: '', MODE: 'fast' } });
	});

	it('keeps its command and its saved values when that question is left, and lets the page close', async () => {
		const user = userEvent.setup();
		const router = showLocal();
		await user.clear(screen.getByLabelText('Command'));
		await user.type(screen.getByLabelText('Command'), 'bun');
		await act(() => router.navigate('/home'));
		await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));
		expect(await screen.findByText('Elsewhere')).toBeInTheDocument();
		expect(onSubmit.mock.calls.filter(([, entry]) => entry.command !== 'node')).toEqual([]);
	});

	it('lets the page close without a question when the change clears nothing, and stores it', async () => {
		const router = showLocal();
		fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'My files' } });
		await act(() => router.navigate('/home'));
		expect(screen.getByText('Elsewhere')).toBeInTheDocument();
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(onSubmit).toHaveBeenCalledTimes(1);
		expect(sent()).toMatchObject({ name: 'My files', command: 'node' });
	});

	it('removes one variable and keeps the others', async () => {
		const user = userEvent.setup();
		showLocal();
		await user.click(screen.getByRole('button', { name: 'Remove API_KEY variable' }));
		await saved();
		expect(sent().env).toEqual({ MODE: 'fast' });
	});
});

describe('a remote server', () => {
	it('shows only the end of its saved secrets and does not send them back', async () => {
		render(<McpServerForm initial={{ id: 'docs', entry: remote }} onSubmit={onSubmit} />);
		const token = screen.getByLabelText('Access token (optional)');
		expect(token).toHaveValue('');
		expect(token).toHaveAttribute('type', 'password');
		expect(token).toHaveAttribute('placeholder', '****1234');
		fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Papers' } });
		await saved();
		expect(sent().token).toBeUndefined();
		expect(sent().client_secret).toBeUndefined();
	});

	it('clears a saved secret only on request, and the other one stays', async () => {
		const user = userEvent.setup();
		render(<McpServerForm initial={{ id: 'docs', entry: remote }} onSubmit={onSubmit} />);
		await user.click(screen.getByRole('button', { name: 'Remove the saved access token', hidden: true }));
		await saved();
		expect(sent().token).toBe('');
		expect(sent().client_secret).toBeUndefined();
	});

	it('loses its client secret in the same way', async () => {
		const user = userEvent.setup();
		render(<McpServerForm initial={{ id: 'docs', entry: remote }} onSubmit={onSubmit} />);
		await user.click(screen.getByRole('button', { name: 'Remove the saved client secret', hidden: true }));
		await saved();
		expect(sent().client_secret).toBe('');
		expect(sent().token).toBeUndefined();
	});

	it('loses its saved client ID only when the field is emptied', async () => {
		render(<McpServerForm initial={{ id: 'docs', entry: { ...remote, client_id: 'saved-id' } as McpData }} onSubmit={onSubmit} />);
		fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Papers' } });
		await saved();
		expect(sent()).toMatchObject({ client_id: 'saved-id' });
		onSubmit.mockClear();
		fireEvent.change(screen.getByLabelText('Client ID (optional)'), { target: { value: '' } });
		await saved();
		expect(sent()).toMatchObject({ client_id: '' });
	});

	it('keeps when its tools ask first', async () => {
		render(<McpServerForm initial={{ id: 'docs', entry: { ...remote, require_approval: 'always' } }} onSubmit={onSubmit} />);
		fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Papers' } });
		await saved();
		expect(sent().require_approval).toBe('always');
	});

	it('gets a new address only when the field is left, and never an empty one', async () => {
		const user = userEvent.setup();
		render(<McpServerForm initial={{ id: 'docs', entry: remote }} onSubmit={onSubmit} />);
		const address = screen.getByLabelText('Server URL');
		await user.clear(address);
		await user.click(document.body);
		await act(() => new Promise((resolve) => setTimeout(resolve, 600)));
		expect(onSubmit).not.toHaveBeenCalled();
		await user.type(address, 'https://new.example/mcp');
		await act(() => new Promise((resolve) => setTimeout(resolve, 600)));
		expect(onSubmit).not.toHaveBeenCalled();
		await user.click(document.body);
		await saved();
		expect(sent().url).toBe('https://new.example/mcp');
	});

	it('is saved when the page is left in the middle of a change', () => {
		const { unmount } = render(<McpServerForm initial={{ id: 'docs', entry: remote }} onSubmit={onSubmit} />);
		fireEvent.change(screen.getByLabelText('Server URL'), { target: { value: 'https://new.example/mcp' } });
		unmount();
		expect(onSubmit).toHaveBeenCalledTimes(1);
		expect(sent().url).toBe('https://new.example/mcp');
	});

	it('says why it could not be saved', async () => {
		onSubmit.mockRejectedValue(new Error('This address is not allowed.'));
		render(<McpServerForm initial={{ id: 'docs', entry: remote }} onSubmit={onSubmit} />);
		fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Papers' } });
		expect(await screen.findByText('This address is not allowed.')).toBeInTheDocument();
	});
});
