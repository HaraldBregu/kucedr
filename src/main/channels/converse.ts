import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { channelPlace } from './place';
import type { ChannelIo } from './receive';
import { channelRecord } from './record';
import { talk } from './talk';
import { phrase } from '../phrase';

const MOVES = 10;

export async function converse(
	id: string,
	from: { sender: string; conversation: string },
	text: string,
	at: number,
	run: ChannelIo['run']
): Promise<unknown> {
	// Only a chat app's first channel talks to the main agent; each one added to it talks to a bot of its own.
	if (channelRecord(id).plugin) return talk(id, from.conversation, text, at, run);
	let place = channelPlace(id, from.conversation);
	for (let moves = 0; moves <= MOVES; moves += 1) {
		const reply = await run(place.session, text, {
			workspace: place.workspace.id,
			at,
			...(moves
				? { note: `This chat now works in the workspace "${place.workspace.name}". What you wrote in the answer that ended with the switch was not sent to the user: put what they still need from it in your reply. Go on there with what the user asked; when nothing is left to do, tell them where you are.` }
				: {}),
		});
		const { links, session, workspace = DEFAULT_WORKSPACE } = channelRecord(id);
		if (!Object.hasOwn(links, from.sender)) return undefined;
		if (workspace === place.workspace.id || session !== place.session) return reply;
		const next = channelPlace(id, from.conversation);
		if (next.session !== place.session) return reply;
		place = next;
	}
	throw new Error(phrase('channelMovedTooOften', { max: MOVES }));
}
