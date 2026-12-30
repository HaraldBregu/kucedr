import { z } from 'zod';
import { deliver } from '../../../channels/deliver';
import { channelRecord } from '../../../channels/record';
import { running } from '../../../channels/running';
import { channelsState } from '../../../channels/state';
import { tool } from '../tool';

export const channelsTool = tool({
	id: 'channels',
	category: 'system',
	name: 'Channels',
	description:
		"The chat apps (channels, such as Telegram) the user reaches this app from. action list returns each channel with its id, chat app, account and state (off, starting, ready or error). action state returns one channel whole: whether it is switched on, its state and error, the people linked to it with the conversation that reaches each, marked shared when others read it too because that person has not written directly yet, and under places where it can post without anyone writing there first, such as Discord server channels, each with its conversation, name and server. action send sends text to a channel that is ready: to conversation, a linked person's or a place's, or to the only one linked, directly, when conversation is left out. Everyone in a place or a shared conversation reads what is sent there.",
	inputSchema: z.object({
		action: z.enum(['list', 'state', 'send']),
		channel: z.string().trim().min(1).optional().describe('state, send: the channel id from list.'),
		conversation: z.string().trim().min(1).optional().describe("send: a conversation from state, a linked person's or a place's; needed for a place, for a shared one and when more than one is linked."),
		text: z.string().trim().min(1).optional().describe('send: the message, as plain text.'),
	}),
	execute: ({ action, channel, conversation, text }) => {
		const channels = channelsState().channels;
		if (action === 'list')
			return channels.map(({ id, title, account, state }) => ({ id, app: title, ...(account ? { account } : {}), state }));
		const found = channels.find((entry) => entry.id === channel);
		if (!found) throw new Error(`no channel has the id "${channel ?? ''}". The channels are: ${channels.map((entry) => entry.id).join(', ') || 'none'}.`);
		const { id, title, account, enabled, state, error } = found;
		const links = Object.entries(channelRecord(id).links);
		const places = (running.get(id)?.places ?? []).map(({ id: place, ...rest }) => ({ conversation: place, ...rest }));
		const shared = new Set([...links.flatMap(([, link]) => (link.group ? [link.conversation] : [])), ...places.map((place) => place.conversation)]);
		const linked = links.map(([sender, link]) => {
			const reaches = link.direct ?? link.conversation ?? sender;
			return { name: link.name, conversation: reaches, ...(shared.has(reaches) ? { shared: true } : {}) };
		});
		if (action === 'state')
			return { id, app: title, ...(account ? { account } : {}), enabled, state, ...(error ? { error } : {}), linked, ...(places.length ? { places } : {}) };
		if (!text) throw new Error('send needs text.');
		const people = [...new Set(linked.map((link) => link.conversation))];
		const targets = [...new Set([...people, ...places.map((place) => place.conversation)])];
		if (!targets.length) throw new Error(`nobody is linked to ${id}. The user links themselves in Settings › Channels.`);
		const group = people.length === 1 && shared.has(people[0]!);
		const to = conversation ?? (people.length === 1 && !group ? people[0]! : undefined);
		if (!to || !targets.includes(to))
			throw new Error(`conversation must be one of: ${targets.join(', ')}. action state names them.${group ? ' No linked person has written directly yet, only from a group or server channel, where everyone reads what is sent.' : ''}`);
		if (state !== 'ready') throw new Error(`${id} is ${state}, so nothing can be sent now.`);
		if (!deliver(id, to, text)) throw new Error(`${id} lost its connection, so the message may not have arrived.`);
		return `Sent to ${to} on ${id}.`;
	},
});
