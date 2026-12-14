import type { BotStatus } from '../../shared/bot';

// The turn loops running now, by bot id, oldest first.
export const botLoops = new Map<string, BotStatus[]>();
