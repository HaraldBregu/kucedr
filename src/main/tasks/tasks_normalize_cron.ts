import cron from 'node-cron';
import { cronInterval } from './tasks_interval';
import { MIN_TASK_INTERVAL_MINUTES } from './tasks_limits';
import { phrase } from '../phrase';

export function normalizeCron(expression: string): string {
	const normalized = expression.trim().replace(/\s+/g, ' ');
	if (!normalized) return normalized;
	if (normalized.split(' ').length !== 5 || !cron.validate(normalized)) {
		throw new Error(`Invalid cron expression: ${expression}`);
	}
	if (cronInterval(normalized) < MIN_TASK_INTERVAL_MINUTES) {
		throw new Error(phrase('taskInterval', { MIN_TASK_INTERVAL_MINUTES }));
	}
	return normalized;
}
