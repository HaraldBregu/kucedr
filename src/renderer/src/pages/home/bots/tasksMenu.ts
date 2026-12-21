import type { TFunction } from 'i18next';

// The menu of a bot's background tasks, from a right-click on their header: a new one, or all of them at once.
export function openTasksMenu({
	count,
	canRun,
	t,
	onNew,
	onRunAll,
	onDeleteAll,
}: {
	readonly count: number;
	readonly canRun: boolean;
	readonly t: TFunction;
	readonly onNew: () => void;
	readonly onRunAll: () => void;
	readonly onDeleteAll: () => void;
}): void {
	void window.win
		.showContextMenu([
			{ id: 'new', label: t('bots.addTask', 'Add a background task') },
			{ type: 'separator' as const },
			{ id: 'run-all', label: t('bots.runAll', 'Run all now'), enabled: canRun && count > 0 },
			{ id: 'delete-all', label: t('bots.removeAllTasks', 'Remove all tasks'), enabled: count > 0 },
		])
		.then((action) => {
			if (action === 'new') onNew();
			if (action === 'run-all') onRunAll();
			if (action === 'delete-all') onDeleteAll();
		});
}
