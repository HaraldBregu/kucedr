import type { TFunction } from 'i18next';

// The menu of one background task of a bot, from its ⋮ button or a right-click, in both windows.
export function openTaskMenu({
	canRun,
	t,
	onOpen,
	onRun,
	onRemove,
}: {
	readonly canRun: boolean;
	readonly t: TFunction;
	readonly onOpen: () => void;
	readonly onRun: () => void;
	readonly onRemove: () => void;
}): void {
	void window.win
		.showContextMenu([
			{ id: 'open', label: t('bots.openTask', 'Open task') },
			{ id: 'run', label: t('bots.runNow', 'Run now'), enabled: canRun },
			{ type: 'separator' as const },
			{ id: 'remove', label: t('bots.removeTask', 'Remove task') },
		])
		.then((action) => {
			if (action === 'open') onOpen();
			if (action === 'run') onRun();
			if (action === 'remove') onRemove();
		});
}
