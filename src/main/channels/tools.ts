import { CHANNEL_TOOLS } from '../../shared/channel';
import { channelStore } from './store';

/** The tools the main agent has in a chat that came from a channel: the ones picked, out of those a channel may have. */
export function channelTools(): string[] {
	return channelStore().get('tools').filter((id) => CHANNEL_TOOLS.includes(id));
}
