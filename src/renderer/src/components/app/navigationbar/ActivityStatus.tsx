import React from 'react';
import { CircleAlert, CircleCheck, CircleSlash, CircleX, Clock, Loader2 } from '@kucedr/icons';
import type { CodingActivityStatus } from '@shared/coding_types';
import { cn } from '@/lib/utils';

const ICONS = {
	running: Loader2,
	waiting: CircleAlert,
	queued: Clock,
	idle: CircleCheck,
	cancelled: CircleSlash,
	failed: CircleX,
} as const;

export function ActivityStatus({ status }: { readonly status: CodingActivityStatus }): React.JSX.Element {
	const Icon = ICONS[status];
	return (
		<Icon
			aria-hidden="true"
			strokeWidth={1.8}
			className={cn(
				'size-4 shrink-0',
				status === 'running' && 'animate-spin',
				status === 'waiting' && 'text-amber-500',
				status === 'failed' && 'text-destructive',
				(status === 'queued' || status === 'idle' || status === 'cancelled') && 'text-muted-foreground'
			)}
		/>
	);
}
