import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18next from 'i18next';
import en from '../../../resources/i18n/en/main.json';
import { Claims } from '../../../src/renderer/src/pages/home/components/Claims';
import { claimsOf } from '../../../src/renderer/src/pages/home/components/claim';
import { SpacesContext } from '../../../src/renderer/src/spaces/context';
import type { WorkspaceInfo } from '../../../src/shared/workspaces_types';
import { flush } from './flush';

const caseInfo = jest.fn();
const caseOpen = jest.fn();
const answer = 'The company was founded in Vienna in 1994. [capture:one] It employs more than forty people today. [capture:made-up]';

async function show(content: string, sealed = true) {
	const view = render(
		<SpacesContext.Provider value={{ current: 'case', workspaces: [{ id: 'case', name: 'Case', sealed } as WorkspaceInfo], select: async () => undefined }}>
			<Claims content={content} />
		</SpacesContext.Provider>
	);
	await flush();
	return view;
}

beforeEach(() => {
	caseInfo.mockReset().mockResolvedValue({ captures: [{ id: 'one', file: 'one.pdf', title: 'Register', url: 'https://register.example/', time: 'now', sha256: 'abc' }] });
	caseOpen.mockReset().mockResolvedValue(undefined);
	Object.defineProperty(window, 'workspaces', { configurable: true, value: { caseInfo, caseOpen } });
});

it('reads each statement of an answer with the captures it names', () => {
	expect(
		claimsOf(
			[
				'# The company and everything it does',
				'- **The company** was founded in Vienna in 1994 [capture:one][capture:two].',
				'1. It has a second office in Graz! It pays its taxes on time, says the register. [capture:three]',
				'Did it change its name in the year 2001?',
				'Too short.',
			].join('\n')
		)
	).toEqual([
		{ text: 'The company was founded in Vienna in 1994.', captures: ['one', 'two'] },
		{ text: 'It has a second office in Graz!', captures: [] },
		{ text: 'It pays its taxes on time, says the register.', captures: ['three'] },
	]);
});

it('marks a claim whose capture does not exist as unverified', async () => {
	await show(answer);
	await userEvent.click(screen.getByRole('button'));
	const [first, second] = screen.getAllByRole('listitem');
	expect(within(first).getByText('Register')).toHaveAttribute('title', expect.stringContaining('SHA-256 abc'));
	expect(within(first).queryByText('chat.claims.unverified')).not.toBeInTheDocument();
	expect(within(second).getByText('chat.claims.unverified')).toBeInTheDocument();
	await userEvent.click(within(first).getByText('Register'));
	expect(caseOpen.mock.calls).toEqual([['case', 'one.pdf']]);
});

it('counts a claim whose capture does not exist among the unverified ones', async () => {
	i18next.addResourceBundle('en', 'translation', en, true, true);
	try {
		await show(answer);
		expect(screen.getByRole('button')).toHaveTextContent('2 claims, 1 unverified');
	} finally {
		i18next.removeResourceBundle('en', 'translation');
	}
});

it('verifies nothing when the captures cannot be read', async () => {
	caseInfo.mockRejectedValue(new Error('gone'));
	await show(answer);
	await userEvent.click(screen.getByRole('button'));
	expect(screen.getAllByText('chat.claims.unverified')).toHaveLength(2);
});

it('stays away from chats outside a sealed case', async () => {
	const { container } = await show(answer, false);
	expect(container).toBeEmptyDOMElement();
	expect(caseInfo).not.toHaveBeenCalled();
});
