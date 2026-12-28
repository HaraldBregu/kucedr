import type { TFunction } from 'i18next';
import type { useConfirmation } from '@/components/ui/confirmation';

// Asks before a background task of a bot is run now or removed.
export function confirmTask(action: 'run' | 'remove', t: TFunction, confirm: ReturnType<typeof useConfirmation>['confirm']): Promise<boolean> {
	return confirm(
		action === 'run'
			? {
					title: t('bots.runNow', 'Run now'),
					description: t('bots.confirmRunTask', 'Run this background task now?'),
					confirmLabel: t('bots.run', 'Run'),
					confirmVariant: 'default',
				}
			: {
					title: t('bots.removeTask', 'Remove task'),
					description: t('bots.confirmRemoveTask', 'Remove this background task? It will no longer run.'),
					confirmLabel: t('common.remove', 'Remove'),
				}
	);
}
