import { useEffect } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate, type NavigateFunction } from 'react-router-dom';
import WorkspacePage from '../../../src/renderer/src/pages/workspace/Page';
import { active } from '../../../src/renderer/src/spaces/active';
import { SpacesContext } from '../../../src/renderer/src/spaces/context';

let mockPlatform = 'mac';

jest.mock('@/lib/platform', () => ({
	get platform() {
		return mockPlatform;
	},
	IS_MAC: false,
}));
jest.mock('../../../src/renderer/src/components/app/SidebarFooter', () => ({ AppSidebarFooter: () => null }));
jest.mock('../../../src/renderer/src/components/app/base/page', () => ({
	PageContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
	Split: ({ sidebar, children }: { sidebar: React.ReactNode; children: React.ReactNode }) => <div>{sidebar}{children}</div>,
}));
jest.mock('../../../src/renderer/src/pages/workspace/Viewer', () => ({ WorkspaceViewer: ({ file }: { file: { path: string } | null }) => <p>open: {file?.path ?? 'nothing'}</p> }));

const listWorkspaceFiles = jest.fn();
let go: NavigateFunction;
let place: string;

function Place(): null {
	const { pathname, search } = useLocation();
	const navigate = useNavigate();
	useEffect(() => {
		go = navigate;
		place = decodeURIComponent(pathname + search);
	});
	return null;
}

const page = (space: string): React.JSX.Element => (
	<SpacesContext.Provider value={{ current: space, workspaces: [], select: async () => undefined }}>
		<WorkspacePage key={space} />
		<Place />
	</SpacesContext.Provider>
);

function open(start: string): (space: string) => void {
	const view = (space: string): React.JSX.Element => <MemoryRouter initialEntries={[{ pathname: '/workspace', search: `?${new URLSearchParams({ file: start })}`, key: crypto.randomUUID() }]}>{page(space)}</MemoryRouter>;
	const { rerender } = render(view('default'));
	return (space) => {
		active.id = space;
		rerender(view(space));
	};
}

beforeEach(() => {
	mockPlatform = 'mac';
	active.id = 'default';
	localStorage.clear();
	sessionStorage.clear();
	listWorkspaceFiles.mockReset().mockResolvedValue([]);
	Object.assign(window, {
		browserPane: { onChanged: () => () => undefined, state: async () => ({ tabs: [], acting: [], downloads: [], reopen: false }), command: jest.fn() },
		agent: { listWorkspaceFiles, onWorkspaceChanged: () => () => undefined },
		app: { getWorkspaceWideContent: async () => false, getWorkspaceReader: async () => ({}) },
	});
});

it("opens each workspace's own last file when the workspace is switched, and none where there is none", async () => {
	localStorage.setItem('workspace-selected-file@work', 'plan.md');
	const enter = open('notes.md');
	expect(await screen.findByText('open: notes.md')).toBeInTheDocument();
	enter('work');
	expect(await screen.findByText('open: plan.md')).toBeInTheDocument();
	expect(place).toBe('/workspace?file=plan.md');
	enter('empty');
	expect(await screen.findByText('open: nothing')).toBeInTheDocument();
	expect(place).toBe('/workspace');
	expect(localStorage.getItem('workspace-selected-file@work')).toBe('plan.md');
	expect(localStorage.getItem('workspace-selected-file@empty')).toBeNull();
	enter('default');
	expect(await screen.findByText('open: notes.md')).toBeInTheDocument();
});

it('does not open a file of another workspace on the way back', async () => {
	const enter = open('notes.md');
	expect(await screen.findByText('open: notes.md')).toBeInTheDocument();
	await act(async () => go({ pathname: '/workspace', search: '?file=second.md' }));
	enter('work');
	expect(await screen.findByText('open: nothing')).toBeInTheDocument();
	await act(async () => go(-1));
	await waitFor(() => expect(place).toBe('/workspace'));
	expect(screen.getByText('open: nothing')).toBeInTheDocument();
});

it.each([
	['marks', 'win', 'page'],
	['does not mark', 'linux', null],
])('%s the file in the tree that was opened with backslashes in its path on %s', async (_marks, platform, mark) => {
	mockPlatform = platform;
	listWorkspaceFiles.mockResolvedValue([{ type: 'directory', name: 'docs', path: 'docs', children: [{ type: 'file', name: 'plan.md', path: 'docs/plan.md' }] }]);
	open('docs\\plan.md');
	const file = await screen.findByRole('button', { name: 'plan.md' });
	await act(async () => undefined);
	expect(file.getAttribute('aria-current')).toBe(mark);
});
