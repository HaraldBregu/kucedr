import { channelStore } from './store';

/** The tools the main agent has in a chat that came from a channel. Nobody is there to answer a question, so `ask` is never one. */
export function channelTools(): string[] {
	return channelStore().get('tools').filter((id) => id !== 'ask');
}
