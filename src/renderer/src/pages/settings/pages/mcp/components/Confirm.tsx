import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useBlocker } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';

export function McpConfirm({
	open,
	waits,
	onCancel,
	onConfirm,
}: {
	readonly open: boolean;
	readonly waits: () => boolean;
	readonly onCancel: () => void;
	readonly onConfirm: () => void;
}): ReactElement {
	const { t } = useTranslation();
	const blocker = useBlocker(
		({ currentLocation, nextLocation }) => currentLocation.pathname !== nextLocation.pathname && waits()
	);
	const answer = (act: () => void): void => {
		act();
		blocker.proceed?.();
	};
	return (
		<Dialog open={open || blocker.state === 'blocked'} onOpenChange={(next) => !next && answer(onCancel)}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{t('settings.mcp.form.clearValuesTitle')}</DialogTitle>
					<DialogDescription>{t('settings.mcp.form.clearValuesDescription')}</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<Button type="button" variant="outline" onClick={() => answer(onCancel)}>
						{t('common.cancel')}
					</Button>
					<Button type="button" variant="destructive" onClick={() => answer(onConfirm)}>
						{t('settings.mcp.form.clearValuesConfirm')}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
