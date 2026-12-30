import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ToolsPage from '../../../src/renderer/src/pages/settings/pages/assistant/tools/Page';

jest.mock('react-i18next', () => ({
	useTranslation: () => ({
		t: (key: string, fallback?: string | { defaultValue?: string }) =>
			(typeof fallback === 'string' ? fallback : fallback?.defaultValue) ?? key,
	}),
}));

it('loads and changes Voice tools independently of Chat and its search configuration', async () => {
	const user = userEvent.setup();
	const chat = { tools: { search_web: { permission: 'deny' } }, mcp: {} };
	let voice = { tools: { search_web: { permission: 'ask' } }, mcp: {} };
	const getToolProfile = jest.fn(async (profile) => (profile === 'voice' ? voice : chat));
	const setToolProfileTool = jest.fn(async (profile, tool, settings) => {
		if (profile === 'voice') voice = { ...voice, tools: { ...voice.tools, [tool.id]: settings } };
		return voice;
	});
	const getSettings = jest.fn();
	Object.defineProperty(window, 'agent', {
		configurable: true,
		value: { getToolProfile, setToolProfileTool },
	});
	Object.defineProperty(window, 'search', { configurable: true, value: { getSettings } });
	render(<ToolsPage profile="voice" />);
	const ask = await screen.findByRole('button', { name: 'Search web: Ask' });
	await waitFor(() => expect(ask).toHaveAttribute('aria-pressed', 'true'));
	expect(getToolProfile).toHaveBeenCalledWith('voice');
	expect(getSettings).not.toHaveBeenCalled();
	await user.click(screen.getByRole('button', { name: 'Search web: Always Allow' }));
	await waitFor(() =>
		expect(setToolProfileTool).toHaveBeenCalledWith(
			'voice',
			{ kind: 'builtin', id: 'search_web' },
			{ permission: 'allow' }
		)
	);
	expect(chat.tools.search_web.permission).toBe('deny');
});

it('lists for Voice only the tools a voice conversation has', async () => {
	const permission = { permission: 'allow' };
	Object.defineProperty(window, 'agent', {
		configurable: true,
		value: { getToolProfile: jest.fn().mockResolvedValue({ tools: { media: permission, mdl__openai__image: permission }, mcp: {} }) },
	});
	render(<ToolsPage profile="voice" />);
	await waitFor(() => expect(screen.getByRole('button', { name: 'Search web: Ask' })).toBeEnabled());
	const names = screen.getAllByRole('button', { name: /: Ask$/ }).map((button) => button.getAttribute('aria-label')?.replace(/: Ask$/, ''));
	expect(names.sort()).toEqual([
		'Application',
		'Apply patch',
		'Channels',
		'Edit file',
		'Execute command',
		'Fetch web page',
		'Manage process',
		'Read file',
		'Search web',
		'Task',
		'Use web browser',
		'Write file',
	]);
	expect(screen.getByText('Profile')).toBeInTheDocument();
	expect(screen.queryByText('Request user input')).not.toBeInTheDocument();
});
