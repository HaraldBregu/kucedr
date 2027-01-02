import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PermissionsPage from '../../../src/renderer/src/pages/settings/pages/permissions/Page';

jest.mock('react-i18next', () => ({
	useTranslation: () => ({ t: (key: string, values?: { tools?: string }) => [key.split('.').at(-1) ?? key, values?.tools].filter(Boolean).join(' ') }),
}));

const rule = (root: string) => ({ root, recursive: true });
const workspaceRule = rule('/workspace');
const permissions = {
	read: { allow: [workspaceRule, rule('/shared')], deny: [rule('/blocked')] },
	write: { allow: [workspaceRule, rule('/shared')], deny: [rule('/blocked')] },
	exec: { allow: [workspaceRule], deny: [rule('/blocked')] },
};
const view = {
	...permissions,
	protected: { read: ['/home/.ssh'], write: ['/home/.zshrc'] },
	dropped: [],
};
const agentApi = {
	policyGet: jest.fn(),
	getWorkspaceLocation: jest.fn(),
	policyPickDirectory: jest.fn(),
	policyNormalizeDirectory: jest.fn(),
	policySet: jest.fn(),
	policyReset: jest.fn(),
	policyGrants: jest.fn(),
	policyUses: jest.fn(),
	policyRevoke: jest.fn(),
};
const appApi = {
	getSandboxStatus: jest.fn(),
	setupSandbox: jest.fn(),
};
const workspacesApi = { onChanged: jest.fn() };

beforeAll(() => {
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
});

beforeEach(() => {
	jest.clearAllMocks();
	Object.defineProperty(window, 'agent', { configurable: true, value: agentApi });
	Object.defineProperty(window, 'app', { configurable: true, value: appApi });
	Object.defineProperty(window, 'workspaces', { configurable: true, value: workspacesApi });
	workspacesApi.onChanged.mockReturnValue(() => undefined);
	agentApi.policyGet.mockResolvedValue(JSON.parse(JSON.stringify(view)));
	agentApi.getWorkspaceLocation.mockResolvedValue('/workspace');
	agentApi.policyPickDirectory.mockResolvedValue(undefined);
	agentApi.policyNormalizeDirectory.mockImplementation(async (value: string) => value);
	agentApi.policySet.mockImplementation(async (value) => ({ ...view, ...value }));
	agentApi.policyReset.mockResolvedValue(JSON.parse(JSON.stringify(view)));
	agentApi.policyGrants.mockResolvedValue({ chat: [], voice: [], tasks: [] });
	agentApi.policyUses.mockResolvedValue([]);
	appApi.getSandboxStatus.mockResolvedValue({ state: 'ready', platform: 'darwin' });
});

describe('Permissions settings', () => {
	it('renders the fixed workspace first and blocked paths distinctly', async () => {
		render(<PermissionsPage />);

		const workspace = await screen.findByText('/workspace');
		expect(workspace.closest('[class*="grid"]')).toHaveTextContent('workspaceDescription');
		expect(screen.getByText('/blocked').closest('[class*="grid"]')).toHaveTextContent('blocked');
		expect(screen.getAllByRole('button', { name: 'removeLocation' })).toHaveLength(2);
	});

	it('takes no other rule for the workspace, so each one can be seen and removed', async () => {
		agentApi.policyGet.mockResolvedValue({ ...view, read: { allow: [rule('/other'), workspaceRule], deny: [] }, write: { allow: [rule('/other')], deny: [] }, exec: { allow: [rule('/other')], deny: [] } });
		render(<PermissionsPage />);

		await screen.findByText('/other');
		expect(screen.getAllByRole('button', { name: 'removeLocation' })).toHaveLength(2);
		expect(screen.getAllByText('/workspace').length).toBeGreaterThan(0);
	});

	it('shows the protected locations read-only', async () => {
		render(<PermissionsPage />);

		expect((await screen.findByText('/home/.ssh')).closest('[class*="grid"]')).toHaveTextContent(
			'builtIn'
		);
		expect(screen.getByText('/home/.zshrc')).toBeInTheDocument();
		expect(screen.queryByText('droppedNotice')).not.toBeInTheDocument();
	});

	it('shows rules that could not be converted', async () => {
		agentApi.policyGet.mockResolvedValue({ ...view, dropped: ['/old/*/glob/**'] });
		render(<PermissionsPage />);

		expect(await screen.findByText('droppedNotice')).toBeInTheDocument();
	});

	it('uses the picker, adds one deduplicated trusted location, and saves the schema', async () => {
		const user = userEvent.setup();
		agentApi.policyPickDirectory.mockResolvedValue('/picked');
		render(<PermissionsPage />);
		await screen.findByText('/workspace');

		await user.click(screen.getByRole('button', { name: 'browse' }));
		await waitFor(() =>
			expect(screen.getByPlaceholderText('pathPlaceholder')).toHaveValue('/picked')
		);
		await user.click(screen.getByRole('button', { name: 'add' }));
		expect(await screen.findByText('/picked')).toBeInTheDocument();
		await user.click(screen.getByRole('button', { name: 'save' }));

		await waitFor(() =>
			expect(agentApi.policySet).toHaveBeenCalledWith({
				read: { ...permissions.read, allow: [...permissions.read.allow, rule('/picked')] },
				write: { ...permissions.write, allow: [...permissions.write.allow, rule('/picked')] },
				exec: { ...permissions.exec, allow: [...permissions.exec.allow, rule('/picked')] },
			})
		);
	});

	it('removes a custom rule from every tool while keeping the workspace', async () => {
		const user = userEvent.setup();
		render(<PermissionsPage />);
		const shared = await screen.findByText('/shared');
		const row = shared.closest('[class*="grid"]');
		expect(row).not.toBeNull();
		await user.click(within(row as HTMLElement).getByRole('button', { name: 'removeLocation' }));
		await user.click(screen.getByRole('button', { name: 'save' }));

		await waitFor(() =>
			expect(agentApi.policySet).toHaveBeenCalledWith({
				read: { ...permissions.read, allow: [workspaceRule] },
				write: { ...permissions.write, allow: [workspaceRule] },
				exec: permissions.exec,
			})
		);
	});

	it('blocks a trusted folder for the picked kinds only, and leaves nothing trusted there for them', async () => {
		const user = userEvent.setup();
		render(<PermissionsPage />);
		await screen.findByText('/shared');
		await user.type(screen.getByRole('textbox', { name: 'pathLabel' }), '/shared');
		await user.click(screen.getByRole('combobox', { name: 'accessLabel' }));
		await user.click(await screen.findByRole('option', { name: 'blocked' }));
		const kinds = within(screen.getByRole('group', { name: 'toolsLabel' })).getAllByRole('checkbox');
		await user.click(kinds[0]);
		await user.click(kinds[2]);
		await user.click(screen.getByRole('button', { name: 'add' }));
		expect(agentApi.policySet).not.toHaveBeenCalled();
		await user.click(screen.getByRole('button', { name: 'save' }));

		await waitFor(() =>
			expect(agentApi.policySet).toHaveBeenCalledWith({
				read: permissions.read,
				write: { allow: [workspaceRule], deny: [rule('/blocked'), rule('/shared')] },
				exec: permissions.exec,
			})
		);
	});

	it('adds no folder that main refuses, and says why', async () => {
		const user = userEvent.setup();
		agentApi.policyNormalizeDirectory.mockRejectedValue(new Error('The folder must be a full path.'));
		render(<PermissionsPage />);
		await screen.findByText('/shared');
		await user.type(screen.getByRole('textbox', { name: 'pathLabel' }), 'shared/..');
		await user.click(screen.getByRole('button', { name: 'add' }));
		expect(await screen.findByText('The folder must be a full path.')).toBeInTheDocument();
		await user.click(screen.getByRole('button', { name: 'save' }));
		await waitFor(() => expect(agentApi.policySet).toHaveBeenCalledWith(permissions));
	});

	it('shows a block that moved with its folder, and keeps rows not saved yet while the saved rules are the same', async () => {
		const user = userEvent.setup();
		render(<PermissionsPage />);
		await screen.findByText('/blocked');
		await user.type(screen.getByRole('textbox', { name: 'pathLabel' }), '/new');
		await user.click(screen.getByRole('button', { name: 'add' }));
		const [changed] = workspacesApi.onChanged.mock.calls[0];
		await act(async () => changed());
		expect(agentApi.policyGet).toHaveBeenCalledTimes(2);
		expect(screen.getByText('/new')).toBeInTheDocument();

		agentApi.policyGet.mockResolvedValue({ ...view, protected: { ...view.protected, read: [...view.protected.read, '/chats/other'] } });
		await act(async () => changed());
		expect(await screen.findByText('/chats/other')).toBeInTheDocument();
		expect(screen.getByText('/new')).toBeInTheDocument();

		const moved = { ...permissions.read, deny: [rule('/moved')] };
		agentApi.policyGet.mockResolvedValue({ ...view, read: moved, write: moved, exec: { ...permissions.exec, deny: moved.deny } });
		await act(async () => changed());
		expect(await screen.findByText('/moved')).toBeInTheDocument();
		expect(screen.queryByText('/blocked')).not.toBeInTheDocument();
	});

	it('resets through the single policy API', async () => {
		const user = userEvent.setup();
		render(<PermissionsPage />);
		await screen.findByText('/workspace');
		await user.click(screen.getByRole('button', { name: 'reset' }));
		await waitFor(() => expect(agentApi.policyReset).toHaveBeenCalledTimes(1));
	});
});

describe('what each agent may always use', () => {
	it('is listed with its limits and taken back for one agent only', async () => {
		const user = userEvent.setup();
		agentApi.policyGrants.mockResolvedValue({
			chat: [
				{ tool: { kind: 'mcp', serverId: 'mail', toolName: 'send' }, expiresAt: Date.now() + 60_000 },
				{ tool: { kind: 'mcp', serverId: 'files', toolName: 'move' }, workspace: 'default' },
			],
			voice: [{ tool: { kind: 'mcp', serverId: 'mail', toolName: 'list' } }],
			tasks: [],
		});
		let done: (value: object) => void = () => undefined;
		agentApi.policyRevoke.mockReturnValue(new Promise((resolve) => (done = resolve)));
		render(<PermissionsPage />);

		expect(await screen.findByText('grants mail: send (until), files: move (workspaceOnly)')).toBeInTheDocument();
		const [chat, voice, tasks] = screen.getAllByRole('button', { name: 'revokeAll' });
		expect(voice).toBeEnabled();
		expect(tasks).toBeDisabled();
		await user.click(chat);
		expect(voice).toBeDisabled();
		done({ chat: [], voice: [{ tool: { kind: 'mcp', serverId: 'mail', toolName: 'list' } }], tasks: [] });

		await waitFor(() => expect(screen.queryByText(/mail: send/)).not.toBeInTheDocument());
		expect(agentApi.policyRevoke.mock.calls).toEqual([['chat']]);
		expect(screen.getByText('grants mail: list')).toBeInTheDocument();
	});

	it('stays listed when it could not be taken back', async () => {
		const user = userEvent.setup();
		const grants = { chat: [{ tool: { kind: 'mcp', serverId: 'mail', toolName: 'send' } }], voice: [], tasks: [] };
		agentApi.policyGrants.mockResolvedValue(grants);
		agentApi.policyRevoke.mockRejectedValue(new Error('The settings are locked.'));
		render(<PermissionsPage />);

		await screen.findByText('grants mail: send');
		await user.click(screen.getAllByRole('button', { name: 'revokeAll' })[0]);
		expect(await screen.findByText('The settings are locked.')).toBeInTheDocument();
		expect(screen.getByText('grants mail: send')).toBeInTheDocument();
	});

	it('is followed by what was used and what was decided', async () => {
		agentApi.policyUses.mockResolvedValue([
			{ time: 2, tool: 'unknown_tool', action: 'send', principal: 'tasks', child: true, scope: 'external', resource: ['https://mail.example'], decision: 'deny' },
			{ time: 1, tool: 'refused_tool', principal: 'chat', scope: 'external', resource: [], decision: 'reject' },
			{ time: 0, tool: 'usual_tool', principal: 'chat', scope: 'external', resource: [], decision: 'allow' },
		]);
		render(<PermissionsPage />);

		await screen.findByText('unknown_tool · send');
		const row = (title: string): HTMLElement => screen.getByText(title).closest<HTMLElement>('[class*="grid"]')!;
		const use = row('unknown_tool · send');
		expect(use).toHaveTextContent(/tasks · subagent · external/);
		expect(within(use).getByText('https://mail.example')).toBeInTheDocument();
		expect(within(use).getByText('deny')).toHaveAttribute('data-variant', 'destructive');
		expect(within(row('refused_tool')).getByText('reject')).toHaveAttribute('data-variant', 'destructive');
		expect(within(row('usual_tool')).getByText('allow')).not.toHaveAttribute('data-variant', 'destructive');
	});
});

describe('the command sandbox', () => {
	it('is set up only when the button is pressed', async () => {
		const user = userEvent.setup();
		appApi.getSandboxStatus.mockResolvedValue({ state: 'setup_required', platform: 'win32' });
		appApi.setupSandbox.mockResolvedValue({ state: 'ready', platform: 'win32' });
		render(<PermissionsPage />);

		expect(await screen.findByText('setup_required')).toHaveAttribute('data-variant', 'outline');
		expect(appApi.setupSandbox).not.toHaveBeenCalled();
		await user.click(screen.getByRole('button', { name: 'sandboxSetup' }));
		expect(await screen.findByText('ready')).toBeInTheDocument();
		expect(screen.getByText('ready')).toHaveAttribute('data-variant', 'secondary');
		expect(appApi.setupSandbox).toHaveBeenCalledTimes(1);
		expect(screen.queryByRole('button', { name: 'sandboxSetup' })).not.toBeInTheDocument();
	});

	it('is not set up from here on a system that needs an administrator for it', async () => {
		appApi.getSandboxStatus.mockResolvedValue({ state: 'setup_required', platform: 'linux', cause: 'missing' });
		render(<PermissionsPage />);

		expect(await screen.findByText('setup_required')).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'sandboxSetup' })).not.toBeInTheDocument();
	});

	it('says why it cannot run commands and is looked at again on request', async () => {
		const user = userEvent.setup();
		appApi.getSandboxStatus.mockResolvedValue({ state: 'unavailable', platform: 'linux', cause: 'missing', message: 'bwrap' });
		render(<PermissionsPage />);

		expect(await screen.findByText('missing')).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'sandboxSetup' })).not.toBeInTheDocument();
		appApi.getSandboxStatus.mockRejectedValue(new Error('No answer.'));
		await user.click(screen.getByRole('button', { name: 'sandboxRecheck' }));
		expect(await screen.findByText('No answer.')).toBeInTheDocument();
	});
});
