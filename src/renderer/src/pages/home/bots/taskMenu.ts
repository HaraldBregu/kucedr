import type { TFunction } from 'i18next';

// The menu of one background task of a bot, from its ⋮ button or a right-click, in both windows. onPause: only for a saved task
// that starts by itself; paused: the user paused it.
export function openTaskMenu({
	canRun,
	paused,
	t,
	onOpen,
	onRun,
	onPause,
	onRemove,
}: {
	readonly canRun: boolean;
	readonly paused?: boolean;
	readonly t: TFunction;
	readonly onOpen: () => void;
	readonly onRun: () => void;
	readonly onPause?: () => void;
	readonly onRemove: () => void;
}): void {
	void window.win
		.showContextMenu([
			{ id: 'open', label: t('bots.openTask', 'Open task') },
			{ id: 'run', label: t('bots.runNow', 'Run now'), enabled: canRun },
			...(onPause ? [{ id: 'pause', label: paused ? t('bots.resumeTask', 'Resume task') : t('bots.pauseTask', 'Pause task') }] : []),
			{ type: 'separator' as const },
			{ id: 'remove', label: t('bots.removeTask', 'Remove task') },
		])
		.then((action) => {
			if (action === 'open') onOpen();
			if (action === 'run') onRun();
			if (action === 'pause') onPause?.();
			if (action === 'remove') onRemove();
		});
}
