import type { WorkspaceShape } from '@shared/workspaces_types';

export const shapes: Record<Exclude<WorkspaceShape, 'none'>, string> = {
	circle: 'rounded-full',
	rounded: 'rounded-md',
	square: 'rounded-none',
	hexagon: 'rounded-none [clip-path:polygon(25%_0,75%_0,100%_50%,75%_100%,25%_100%,0_50%)]',
};
