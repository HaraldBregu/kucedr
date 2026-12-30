import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import TaskEditPage from '../../../src/renderer/src/pages/settings/pages/tasks/edit/Page';

jest.mock('@/components/model-provider-select', () => ({ ModelProviderSelect: () => null, llmProviderGroups: () => [] }));

const task = {
	id: 'task-1',
	name: 'Morning mail',
	prompt: 'Sort the mail.',
	cronExpression: '0 9 * * *',
	toolsAllow: ['read'],
	ceilings: { runTokens: 1000, monthMicros: 2_500_000 },
	model: { providerId: 'openai', modelId: 'gpt' },
	fileTrigger: { folder: 'inbox', suffix: '.md' },
	createdAt: '2026-12-01T08:00:00.000Z',
	updatedAt: '2026-12-01T08:00:00.000Z',
};
const tasks = { list: jest.fn(), update: jest.fn(), webhookPort: jest.fn() };

it('saves only what was changed in the form, so a setting changed elsewhere meanwhile stays', async () => {
	const user = userEvent.setup();
	tasks.list.mockResolvedValue([task]);
	tasks.update.mockResolvedValue(task);
	tasks.webhookPort.mockResolvedValue(undefined);
	Object.assign(window, { tasks });
	render(
		<MemoryRouter initialEntries={['/settings/tasks/task-1/edit']}>
			<Routes>
				<Route path="/settings/tasks/:taskId/edit" element={<TaskEditPage />} />
				<Route path="/settings/tasks/:taskId/detail" element={<p>Task page</p>} />
			</Routes>
		</MemoryRouter>
	);
	const name = await screen.findByRole('textbox', { name: 'settings.cron.form.name' });
	await user.clear(name);
	await user.type(name, 'Letters');
	await user.click(screen.getByRole('button', { name: 'common.save' }));
	expect(await screen.findByText('Task page')).toBeInTheDocument();
	await waitFor(() => expect(tasks.update).toHaveBeenCalledTimes(1));
	expect(tasks.update).toHaveBeenCalledWith('task-1', { name: 'Letters', queue: undefined });
});
