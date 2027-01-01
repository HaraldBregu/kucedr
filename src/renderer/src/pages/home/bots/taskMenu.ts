import type { TFunction } from 'i18next';

// The menu of one background task of a bot, from its ⋮ button or a right-click, in both windows. onPause: only for a saved task
// that starts by itself; paused: the user paused it; onDisable: switches it off or on, as disabled says it is.
export function openTaskMenu({
	canRun,
	paused,
	disabled,
	t,
	onOpen,
	onRun,
	onPause,
	onDisable,
	onRemove,
}: {
	readonly canRun: boolean;
	readonly paused?: boolean;
	readonly disabled?: boolean;
	readonly t: TFunction;
	readonly onOpen: () => void;
	readonly onRun: () => void;
	readonly onPause?: () => void;
	readonly onDisable?: () => void;
	readonly onRemove: () => void;
}): void {
	void window.win
		.showContextMenu([
			{ id: 'open', label: t('bots.openTask', 'Open task') },
			{ id: 'run', label: t('bots.runNow', 'Run now'), enabled: canRun && !disabled },
			...(onPause && !disabled ? [{ id: 'pause', label: paused ? t('bots.resumeTask', 'Resume task') : t('bots.pauseTask', 'Pause task') }] : []),
			...(onDisable ? [{ id: 'disable', label: disabled ? t('bots.enableTask', 'Switch on') : t('bots.disableTask', 'Switch off') }] : []),
			{ type: 'separator' as const },
			{ id: 'remove', label: t('bots.removeTask', 'Remove task') },
		])
		.then((action) => {
			if (action === 'open') onOpen();
			if (action === 'run') onRun();
			if (action === 'pause') onPause?.();
			if (action === 'disable') onDisable?.();
			if (action === 'remove') onRemove();
		});
}
