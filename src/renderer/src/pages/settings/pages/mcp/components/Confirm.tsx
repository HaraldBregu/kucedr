import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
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
	onCancel,
	onConfirm,
}: {
	readonly open: boolean;
	readonly onCancel: () => void;
	readonly onConfirm: () => void;
}): ReactElement {
	const { t } = useTranslation();
	return (
		<Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{t('settings.mcp.form.clearValuesTitle')}</DialogTitle>
					<DialogDescription>{t('settings.mcp.form.clearValuesDescription')}</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<Button type="button" variant="outline" onClick={onCancel}>
						{t('common.cancel')}
					</Button>
					<Button type="button" variant="destructive" onClick={onConfirm}>
						{t('settings.mcp.form.clearValuesConfirm')}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
