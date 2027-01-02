import { createHmac, randomBytes } from 'node:crypto';
import { hookUrl, TERMINAL_HOOK_PREFIX } from '../../../shared/hook';
import type { HostTools } from '../../coding/host/protocol';
import { hookDigest } from '../../tasks/tasks_hook_digest';
import { hookRun } from '../../tasks/tasks_hook_run';
import { serveHooks } from '../../tasks/tasks_hook_serve';
import { hooks, runners } from '../../tasks/tasks_hook_state';
import { vaultKey } from '../../vault/key';
import type { ServedTools } from './serve';

const fallback = randomBytes(32);
const secret = (): Buffer => {
	try {
		return vaultKey();
	} catch {
		// Without the vault a turn that ran on while the app was closed does not reach its tools again.
		return fallback;
	}
};

// Runs a turn of a chat's coding agent with the app's tools for it in reach: through the server Tasks uses for its webhooks, under
// an id and a token that stay the chat's, since a turn that goes on in the agents daemon while the app restarts keeps asking there.
export async function* withTools<T>(session: string, tools: ServedTools, run: (tools: HostTools) => AsyncGenerator<T>): AsyncGenerator<T> {
	const id = `${TERMINAL_HOOK_PREFIX}${session}`;
	const token = createHmac('sha256', secret()).update(id).digest('hex');
	hooks.set(id, hookDigest(token));
	runners.set(id, async (body) => {
		try {
			return await tools.answer(JSON.parse(body) as Record<string, unknown>);
		} catch {
			return 400;
		}
	});
	try {
		yield* run({ url: hookUrl(await serveHooks(hookRun), id), token, list: tools.list });
	} finally {
		hooks.delete(id);
		runners.delete(id);
	}
}
