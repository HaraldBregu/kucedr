import type { BotTask, BotTrigger } from '../bot';

// The task started by these triggers and no others.
export function withTriggers<T extends Pick<BotTask, 'trigger' | 'also'>>(task: T, triggers: readonly BotTrigger[]): Omit<T, 'trigger' | 'also'> & Pick<BotTask, 'trigger' | 'also'> {
	const { trigger: _trigger, also: _also, ...rest } = task;
	const [first, ...also] = triggers;
	return { ...rest, ...(first ? { trigger: first } : {}), ...(also.length ? { also } : {}) };
}
