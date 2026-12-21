import type { WorkEvent } from '../../shared/event_types';

export const eventListeners = new Set<(event: WorkEvent) => void>();

export const lastEmitted = new Map<string, { at: number; skipped: number }>();
export const heldOutput = new Map<string, { bytes: number; lines: number; timer: NodeJS.Timeout }>();
