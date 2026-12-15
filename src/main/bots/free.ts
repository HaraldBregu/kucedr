import type { Bot } from '../../shared/bot';
import { nameTaken } from './taken';

export function freeName(bots: Bot[], workspace: string, name: string, self?: string): string {
	let next = name;
	for (let count = 2; nameTaken(bots, workspace, next, self); count++) next = `${name.slice(0, 59 - String(count).length).trim()} ${count}`;
	return next;
}
