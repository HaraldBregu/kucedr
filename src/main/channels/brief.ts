import { listChannels } from './list';

/** What an agent that answers in a chat from a chat app is told, the main agent and a bot alike: what reaches the user, and that nothing asks. */
export function channelBrief(id: string): string {
	const title = listChannels().find((channel) => channel.id === id)?.title ?? 'a chat app';
	return [
		'## Chat app',
		`The user writes from ${title}. Only the text of your last reply reaches them there, as plain text: no Markdown, no files or pictures, nothing the app shows on screen. Put in it what they need to know. When they write from a group or a server channel, the other people there read your reply too, so leave out what is private unless they ask for it there.`,
		"Nobody can approve a call there, so every tool call runs at once, a subagent's too, without a question. Before one that deletes, overwrites, publishes or pays for something they did not clearly ask for, ask in your reply and wait for their answer.",
	].join('\n');
}
