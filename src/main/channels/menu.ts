import { channelCommands } from './commands';
import { running } from './running';

/** Shows the commands in a conversation's menu of the chat app, or takes them away. Only linked conversations get them. */
export function channelMenu(id: string, conversation: string, shown: boolean): void {
	running.get(id)?.post?.({ type: 'menu', conversation, commands: shown ? channelCommands(id) : [] });
}
