import { render, screen } from '@testing-library/react';
import i18next from 'i18next';
import en from '../../../resources/i18n/en/main.json';
import { Delete } from '../../../src/renderer/src/pages/settings/pages/workspaces/details/Delete';

beforeAll(() => void i18next.addResourceBundle('en', 'translation', en, true, true));
afterAll(() => void i18next.removeResourceBundle('en', 'translation'));

const show = (bots: string[]): void =>
	void render(
		<Delete
			name="Shop"
			contents={{ chats: [], tasks: ['Mail'], bots, browser: false, case: false }}
			sealed={false}
			onExport={jest.fn()}
			onClose={jest.fn()}
			onConfirm={jest.fn()}
		/>
	);

it('names the bots and tells of the terminals that go with a workspace before it is deleted', () => {
	show(['Ada', 'Adam']);
	const gone = screen.getAllByRole('listitem').map((item) => item.textContent);
	expect(gone).toContainEqual(expect.stringContaining('Ada, Adam'));
	expect(gone).toContainEqual(expect.stringMatching(/terminal/i));
});

it('tells of no bots when the workspace has none', () => {
	show([]);
	expect(screen.queryByText(/bot/i)).not.toBeInTheDocument();
});
