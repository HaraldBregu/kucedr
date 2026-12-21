import type { ReactElement } from 'react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { AuthStep } from '@/pages/start/components/AuthStep';

export function SignIn({
	open,
	onOpenChange,
}: {
	readonly open: boolean;
	readonly onOpenChange: (open: boolean) => void;
}): ReactElement {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent>
				<AuthStep embedded />
			</DialogContent>
		</Dialog>
	);
}
