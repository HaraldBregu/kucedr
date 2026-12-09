import type { WorkEvent } from '../../shared/event_types';

export const eventListeners = new Set<(event: WorkEvent) => void>();
