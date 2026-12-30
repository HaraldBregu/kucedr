import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import en from '../../../resources/i18n/en/main.json';
import TaskEditPage from '../../../src/renderer/src/pages/settings/pages/tasks/edit/Page';

const stored = {
	id: 'task-1',
	name: 'Morning mail',
	prompt: 'Sort the mail.',
	cronExpression: '0 9 * * *',
	ceilings: {},
	createdAt: '2026-12-01T08:00:00.000Z',
	updatedAt: '2026-12-01T08:00:00.000Z',
};
const tasks = { list: jest.fn(), update: jest.fn(), create: jest.fn(), webhookPort: jest.fn() };

const edit = async (change: object): Promise<void> => {
	tasks.list.mockResolvedValue([{ ...stored, ...change }]);
	render(
		<MemoryRouter initialEntries={['/settings/tasks/task-1/edit']}>
			<Routes>
				<Route path="/settings/tasks/:taskId/edit" element={<TaskEditPage />} />
				<Route path="/settings/tasks/:taskId/detail" element={<p>Task details</p>} />
			</Routes>
		</MemoryRouter>
	);
	expect(await screen.findByDisplayValue('Morning mail')).toBeInTheDocument();
};

beforeAll(async () => {
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});

beforeEach(() => {
	tasks.update.mockReset().mockResolvedValue({ id: 'task-1' });
	tasks.webhookPort.mockReset().mockResolvedValue(undefined);
	Object.assign(window, { tasks });
});

it('turns the skills of a task that may use all of them off with the Skill switch', async () => {
	const user = userEvent.setup();
	await edit({ toolsAllow: ['read', 'skill'] });
	const skill = screen.getByRole('checkbox', { name: 'Skill' });
	expect(skill).toBeChecked();
	await user.click(skill);
	await user.click(screen.getByRole('button', { name: 'Save' }));
	await waitFor(() => expect(tasks.update).toHaveBeenCalledWith('task-1', { toolsAllow: ['read'], queue: undefined }));
	expect(await screen.findByText('Task details')).toBeInTheDocument();
});

it.each([[['writer']], [[]]])('has no Skill switch for a task with its own list of skills: %j', async (skills: string[]) => {
	await edit({ toolsAllow: ['read'], skills });
	expect(screen.getByRole('checkbox', { name: 'Read file' })).toBeChecked();
	expect(screen.queryByRole('checkbox', { name: 'Skill' })).not.toBeInTheDocument();
});
