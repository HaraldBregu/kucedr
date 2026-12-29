import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';

interface ConfirmationOptions {
	title: string;
	description: string;
	confirmLabel?: string;
	// The confirm button's look; destructive unless the action takes nothing away.
	confirmVariant?: 'default' | 'destructive';
	// Text to type or paste before the confirm button works, for what cannot be undone.
	phrase?: string;
}

export function useConfirmation(): {
	confirm: (options: ConfirmationOptions) => Promise<boolean>;
	dialog: React.JSX.Element;
} {
	const { t } = useTranslation();
	const [options, setOptions] = useState<ConfirmationOptions | null>(null);
	const [typed, setTyped] = useState('');
	const resolveRef = useRef<((confirmed: boolean) => void) | null>(null);
	// Cancel takes the focus before the dialog can tell what had it.
	const focusedRef = useRef<HTMLElement | null>(null);
	const confirm = useCallback((next: ConfirmationOptions): Promise<boolean> => new Promise((resolve) => {
		resolveRef.current = resolve;
		focusedRef.current = document.activeElement as HTMLElement | null;
		setTyped('');
		setOptions(next);
	}), []);
	const close = (confirmed: boolean): void => {
		resolveRef.current?.(confirmed);
		resolveRef.current = null;
		setOptions(null);
	};
	const locked = options?.phrase !== undefined && typed.trim() !== options.phrase.trim();
	return {
		confirm,
		dialog: (
			<Dialog open={options !== null} onOpenChange={(open) => { if (!open) close(false); }}>
				<DialogContent showCloseButton={false} finalFocus={focusedRef}>
					<DialogHeader>
						<DialogTitle>{options?.title}</DialogTitle>
						<DialogDescription>{options?.description}</DialogDescription>
					</DialogHeader>
					{options?.phrase !== undefined && (
						<div className="flex flex-col gap-2 text-sm">
							<p className="text-muted-foreground">
								{t('common.typeToConfirm', 'Type or paste the name to confirm:')}{' '}
								<span className="font-medium break-all text-foreground select-all">{options.phrase}</span>
							</p>
							<Input
								autoFocus
								value={typed}
								aria-label={t('common.typeToConfirm', 'Type or paste the name to confirm:')}
								autoComplete="off"
								spellCheck={false}
								onChange={(event) => setTyped(event.target.value)}
								onKeyDown={(event) => event.key === 'Enter' && !locked && close(true)}
							/>
						</div>
					)}
					<DialogFooter>
						<Button variant="outline" autoFocus={options?.phrase === undefined} onClick={() => close(false)}>{t('common.cancel', 'Cancel')}</Button>
						<Button variant={options?.confirmVariant ?? 'destructive'} disabled={locked} onClick={() => close(true)}>{options?.confirmLabel ?? t('common.delete', 'Delete')}</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		),
	};
}
