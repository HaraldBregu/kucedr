import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import type { WorkspaceInfo } from '@shared/workspaces_types';
import { Excluded } from './Excluded';

interface CreateProps {
	readonly folder: string;
	readonly onClose: (created?: WorkspaceInfo) => void;
}

export function Create({ folder, onClose }: CreateProps): ReactElement {
	const { t } = useTranslation();
	const [excluded, setExcluded] = useState<string[]>([]);
	const [error, setError] = useState('');
	const attempt = (action: Promise<unknown>): void => {
		setError('');
		void action.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
	};
	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
		>
			<DialogContent showCloseButton={false}>
				<DialogHeader>
					<DialogTitle>{t('spaces.createTitle')}</DialogTitle>
					<DialogDescription className="break-all">{folder}</DialogDescription>
				</DialogHeader>
				<div className="max-h-72 overflow-y-auto">
					<Excluded
						folders={excluded}
						onPick={() =>
							attempt(
								window.workspaces
									.pickExcluded()
									.then((picked) => setExcluded((before) => [...new Set([...before, ...picked])]))
							)
						}
						onRemove={(removed) => setExcluded((before) => before.filter((item) => item !== removed))}
					/>
				</div>
				{error && (
					<p role="alert" className="text-sm text-destructive">
						{error}
					</p>
				)}
				<DialogFooter>
					<DialogClose render={<Button variant="outline">{t('common.cancel')}</Button>} />
					<Button type="button" onClick={() => attempt(window.workspaces.create(excluded).then(onClose))}>
						{t('spaces.createConfirm')}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
