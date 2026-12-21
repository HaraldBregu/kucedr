import type { TFunction } from 'i18next';
import type { BrowserDownload } from '../../../../../shared/browser';
import type { Choice } from './choose';

export function downloadChoices(
	downloads: readonly BrowserDownload[],
	t: TFunction,
	answer: (id: string, answer: 'save' | 'cancel' | 'show') => void
): Choice[] {
	return downloads.toReversed().map(({ id, file, state, progress, retry }) => {
		if (state === 'asking' || state === 'saving')
			return {
				label: progress === undefined ? file : `${file} (${Math.round(progress * 100)}%)`,
				items: [
					...(state === 'asking'
						? [{ label: t('browserPane.downloads.save'), run: () => answer(id, 'save') }]
						: []),
					{ label: t('browserPane.downloads.cancel'), run: () => answer(id, 'cancel') },
				],
			};
		return state === 'done'
			? { label: file, run: () => answer(id, 'show') }
			: { label: t('browserPane.downloads.failed', { file }), enabled: retry === true, run: () => answer(id, 'save') };
	});
}
