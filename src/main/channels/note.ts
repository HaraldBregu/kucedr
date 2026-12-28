import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { currentWorkspace } from '../workspaces/current';
import { listWorkspaces } from '../workspaces/list';
import { listChannels } from './list';

export function channelNote(id: string): string {
	const workspaces = listWorkspaces();
	const title = listChannels().find((channel) => channel.id === id)?.title ?? 'a chat app';
	const names = workspaces.map((entry) => {
		const about = [
			...(entry.id === DEFAULT_WORKSPACE ? ['the root workspace, where every new chat starts'] : []),
			...(entry.sealed ? ['a sealed case: it has a separate chat, which starts with the user\'s next message, and neither chat knows what was said in the other'] : []),
			...(entry.missing ? ['its folder was not found, so it cannot be used'] : []),
		];
		return `- ${entry.name}${about.length ? ` (${about.join('; ')})` : ''}`;
	});
	return [
		'## Chat app',
		`The user writes from ${title}. Only the text of your last reply reaches them there, as plain text: no Markdown, no files or pictures, nothing the app shows on screen. Put in it what they need to know. When they write from a group or a server channel, the other people there read your reply too, so leave out what is private unless they ask for it there.`,
		"Nobody can approve a call there, so every tool call runs at once, a subagent's too, without a question. Before one that deletes, overwrites, publishes or pays for something they did not clearly ask for, ask in your reply and wait for their answer.",
		`You are working in the workspace "${workspaces.find((entry) => entry.id === currentWorkspace().id)?.name}". Files, bots, tasks and permission rules belong to their workspace, and those of another one are reached only after the workspace tool's action switch, which moves this chat there and leaves the app's windows as they are. Switch when the user asks to, or when what they want is clearly in another workspace. When you cannot tell which workspace they mean, ask them.`,
		`The user's workspaces:\n${names.join('\n')}`,
	].join('\n');
}
