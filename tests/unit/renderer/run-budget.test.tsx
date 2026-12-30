import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../../../resources/i18n/en/main.json';
import { Budgets } from '../../../src/renderer/src/pages/settings/pages/assistant/budgets';

const agent = { getRunBudget: jest.fn(), setRunBudget: jest.fn() };
const turns = (): HTMLElement => screen.getByRole('spinbutton', { name: 'Model turns per run' });
const tokens = (): HTMLElement => screen.getByRole('spinbutton', { name: 'Tokens per run' });
const save = (): HTMLElement => screen.getByRole('button', { name: 'Save limits' });

beforeAll(async () => {
	await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});

beforeEach(() => {
	agent.getRunBudget.mockReset().mockResolvedValue({ turns: 50, tokens: 400_000 });
	agent.setRunBudget.mockReset().mockImplementation(async (value: object) => value);
	Object.assign(window, { agent });
});

it('changes one limit and keeps the other', async () => {
	const user = userEvent.setup();
	render(<Budgets />);
	await waitFor(() => expect(tokens()).toHaveValue(400_000));
	expect(save()).toBeDisabled();
	await user.clear(tokens());
	await user.type(tokens(), '100000');
	expect(agent.setRunBudget).not.toHaveBeenCalled();
	await user.click(save());
	await waitFor(() => expect(save()).toBeDisabled());
	expect(agent.setRunBudget.mock.calls).toEqual([[{ turns: 50, tokens: 100_000 }]]);
});

it('takes a limit away when its field is emptied, not to zero', async () => {
	const user = userEvent.setup();
	render(<Budgets />);
	await waitFor(() => expect(turns()).toHaveValue(50));
	await user.clear(turns());
	await user.click(save());
	await waitFor(() => expect(agent.setRunBudget.mock.calls).toEqual([[{ tokens: 400_000 }]]));
});

it('says that a limit was not saved and keeps what was typed', async () => {
	const user = userEvent.setup();
	agent.setRunBudget.mockRejectedValue(new Error('busy'));
	render(<Budgets />);
	await waitFor(() => expect(turns()).toHaveValue(50));
	await user.type(turns(), '0');
	await user.click(save());
	expect(await screen.findByText('Could not save run budgets.')).toBeInTheDocument();
	expect(turns()).toHaveValue(500);
	expect(save()).toBeEnabled();
});

it('cannot be changed before the limits in use are known', async () => {
	agent.getRunBudget.mockRejectedValue(new Error('busy'));
	render(<Budgets />);
	expect(await screen.findByText('Could not load run budgets.')).toBeInTheDocument();
	expect(turns()).toBeDisabled();
	expect(save()).toBeDisabled();
});
