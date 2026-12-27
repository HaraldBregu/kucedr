import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function PromptInputControls({
	leadingAction,
	content,
	trailingAction,
	fillActions = false,
}: {
	readonly leadingAction?: ReactNode;
	readonly content?: ReactNode;
	readonly trailingAction?: ReactNode;
	readonly fillActions?: boolean;
}): React.JSX.Element {
	return (
		<div
			data-slot="prompt-input-controls"
			className="flex w-full min-w-0 flex-wrap items-center justify-between gap-2"
		>
			<div data-slot="prompt-input-control-buttons" className="flex shrink-0 items-center">
				{leadingAction}
			</div>
			<div
				data-slot="prompt-input-control-actions"
				className={cn(
					'ml-auto flex min-w-0 flex-wrap items-center justify-end gap-1.5',
					fillActions && 'flex-1'
				)}
			>
				{content}
				{trailingAction}
			</div>
		</div>
	);
}
