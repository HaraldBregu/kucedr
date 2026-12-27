import { getSchedule } from './tasks_get_schedule';
import { hookOpen } from './tasks_hook_open';
import { hookRun } from './tasks_hook_run';
import { serveHooks } from './tasks_hook_serve';
import { phrase } from '../phrase';

export async function readHook(scheduleId: string): Promise<{ port: number; token: string }> {
	const sealed = getSchedule(scheduleId).webhook?.token;
	const token = sealed ? hookOpen(sealed) : '';
	if (!token) throw new Error(phrase('hookNoAddress'));
	return { port: await serveHooks(hookRun), token };
}
