import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { ExternalLink } from '@kucedr/icons';
import type { BrowserPaneTab } from '../../../../../shared/browser';
import { Button } from '@/components/ui/button';

export function BrowserHandoffBar({
	reason,
	onOpen,
	onDismiss,
}: {
	readonly reason: NonNullable<BrowserPaneTab['handoff']>;
	readonly onOpen: () => void;
	readonly onDismiss: () => void;
}): ReactElement {
	const { t } = useTranslation();
	return (
		<div role="region" aria-label={t('browserPane.handoff.label')} className="flex shrink-0 items-center gap-2 border-b bg-muted/50 px-3 py-2 text-xs">
			<ExternalLink className="size-4 shrink-0 text-muted-foreground" />
			<p className="min-w-0 flex-1" role="status">
				{t(`browserPane.handoff.${reason}`)}
			</p>
			{reason === 'refused' ? (
				<Button type="button" size="sm" variant="ghost" onClick={onDismiss}>
					{t('browserPane.handoff.dismiss')}
				</Button>
			) : null}
			<Button type="button" size="sm" onClick={onOpen}>
				{t('browserPane.handoff.open')}
			</Button>
		</div>
	);
}
