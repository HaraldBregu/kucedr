import { listener } from './tasks_hook_state';

export function hookPort(): number | undefined {
	return listener.port;
}
