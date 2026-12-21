import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

type WorkspaceCollisionChoice = 'keep' | 'replace' | null;

export function useCollision(): {
	choose: (name: string, workspace: string) => Promise<WorkspaceCollisionChoice>;
	dialog: React.JSX.Element;
} {
	const { t } = useTranslation();
	const [item, setItem] = useState<{ name: string; workspace: string } | null>(null);
	const resolveRef = useRef<((choice: WorkspaceCollisionChoice) => void) | null>(null);
	const choose = useCallback((name: string, workspace: string): Promise<WorkspaceCollisionChoice> => new Promise((resolve) => {
		resolveRef.current = resolve;
		setItem({ name, workspace });
	}), []);
	const close = (choice: WorkspaceCollisionChoice): void => {
		resolveRef.current?.(choice);
		resolveRef.current = null;
		setItem(null);
	};
	return {
		choose,
		dialog: (
			<Dialog open={item !== null} onOpenChange={(open) => { if (!open) close(null); }}>
				<DialogContent showCloseButton={false}>
					<DialogHeader>
						<DialogTitle>{t('workspaceSidebar.collision', { name: item?.name, workspace: item?.workspace })}</DialogTitle>
						<DialogDescription>{t('workspaceSidebar.collisionWarning')}</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button variant="outline" autoFocus onClick={() => close(null)}>{t('common.cancel', 'Cancel')}</Button>
						<Button variant="destructive" onClick={() => close('replace')}>{t('workspaceSidebar.replace')}</Button>
						<Button onClick={() => close('keep')}>{t('workspaceSidebar.keepBoth')}</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		),
	};
}
