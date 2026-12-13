import { existsSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { AgentChannels } from '../../../../shared/ipc_channels_definitions';
import { checkBot } from '../../../bots/check';
import { createBot } from '../../../bots/create';
import { listenBots } from '../../../bots/listen';
import { removeBot } from '../../../bots/remove';
import { sessionBot } from '../../../bots/session';
import { updateBot } from '../../../bots/update';
import { workspaceBots } from '../../../bots/workspace';
import { resourceRoot } from '../../../shared/resource_root';
import { currentWorkspace } from '../../../workspaces/current';
import { sendToWorkspace } from '../../../workspaces/send';
import { executionScope } from '../../execution/scope';

export const botProperties = z.object({
	name: z.string().trim().min(1).max(60).optional().describe('The bot name; required to create.'),
	description: z.string().max(20_000).optional().describe('What the bot is and does; required to create.'),
	image: z.string().regex(/^[a-z]{1,40}$/).optional().describe('The avatar picture by name, such as developer or researcher; required to create.'),
	color: z.string().regex(/^#[0-9a-f]{6}$/i).optional().describe('The avatar background, #rrggbb; required to create.'),
	shadow: z.enum(['none', 'soft', 'hard', 'glow']).optional().describe('The avatar shadow; none when left out on create.'),
	goal: z.string().max(4000).optional().describe('The one task the bot does by itself in the background, written in full because nobody is there to explain it; empty to clear.'),
	schedule: z.string().optional().describe('Five-field cron for the goal; empty for no schedule.'),
	trigger: z
		.discriminatedUnion('kind', [
			z.object({ kind: z.literal('files'), folder: z.string().max(500).describe('A folder in the workspace files, relative to them.') }),
			z.object({ kind: z.literal('start') }),
			z.object({ kind: z.literal('none') }),
		])
		.optional()
		.describe('What else starts the goal: files when a file changes in the folder, start when the app starts, none to clear.'),
	model: z.object({ providerId: z.string().min(1), modelId: z.string().min(1) }).optional().describe("The bot's model; the app default when left out."),
	effort: z.enum(['none', 'instant', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']).optional(),
	skills: z.array(z.string()).optional().describe('Skills the bot may load, by name; none when left out on create.'),
	toolsOff: z.array(z.string()).optional().describe('Tool ids switched off; required to create.'),
	mcp: z.array(z.string()).optional().describe('The MCP tools the bot may use, each as mcp__<server id>__<tool name>, the id the tool has in your own tool list; none when left out.'),
	toolsAsk: z.array(z.string()).optional().describe('Tool ids that ask the user first in a chat with them; in background work they run without asking.'),
	online: z.boolean().optional().describe("Other users' bots may hand it tasks."),
});

// Makes or deletes the listed bots, or changes one of the user's bots, in the current workspace, from the main chat only.
export function manage(
	action: 'create' | 'update' | 'delete',
	target: string | undefined,
	properties: z.infer<typeof botProperties> = {},
	list: readonly z.infer<typeof botProperties>[] = [],
	names: readonly string[] = []
): unknown {
	const scope = executionScope.getStore();
	const workspace = currentWorkspace();
	if (scope?.source !== 'interactive' || sessionBot(workspace.sessions, scope.sessionId))
		throw new Error(`${action}: only the main chat can make, change or delete bots.`);
	const checkImage = (image: string | undefined): void => {
		if (image && !existsSync(path.join(resourceRoot(), 'resources/bots', `${image}.png`)))
			throw new Error(`${action}: there is no avatar picture named "${image}".`);
	};
	const { name, description, image, color, shadow, trigger, ...rest } = properties;
	checkImage(image);
	const bots = workspaceBots(workspace.id);
	const changed = (): void => {
		listenBots();
		sendToWorkspace(workspace.id, AgentChannels.sessionsChanged);
	};
	if (action === 'create') {
		if (list.length === 0) throw new Error('create: bots needs at least one bot.');
		const taken = new Set(bots.map((item) => item.name.toLowerCase()));
		// Every bot is checked before any is saved, so a bad entry leaves nothing half made.
		const inputs = list.map(({ name, description, image, color, shadow, trigger, ...rest }) => {
			if (!name || !description || !image || !color || !rest.toolsOff)
				throw new Error('create: each bot needs name, description, image, color and toolsOff.');
			if (taken.has(name.toLowerCase())) throw new Error(`create: a bot named "${name}" already exists.`);
			taken.add(name.toLowerCase());
			checkImage(image);
			return checkBot({ skills: [], ...rest, ...(trigger && trigger.kind !== 'none' ? { trigger } : {}), toolsOff: rest.toolsOff, name, prompt: description, avatar: { from: color, to: color, angle: 0, shadow: shadow ?? 'none', image } });
		});
		const made = inputs.map((input) => createBot(input));
		changed();
		return made.map((item) => ({ name: item.name, id: item.id }));
	}
	const find = (target: string | undefined) => {
		const found = bots.find((item) => item.name.toLowerCase() === target?.toLowerCase());
		if (!found) throw new Error(`${action}: no bot is named "${target ?? ''}". Use action list.`);
		return found;
	};
	if (action === 'delete') {
		if (names.length === 0) throw new Error('delete: names needs at least one bot name.');
		// Every name is found before any bot is removed.
		const doomed = [...new Set(names.map(find))];
		for (const item of doomed) removeBot(item.id);
		changed();
		return { deleted: doomed.map((item) => item.name) };
	}
	const current = find(target);
	const saved = updateBot(current.id, {
		name: name ?? current.name,
		prompt: description ?? current.prompt,
		model: current.model,
		effort: current.effort,
		skills: current.skills,
		toolsOff: current.toolsOff,
		toolsAsk: current.toolsAsk,
		mcp: current.mcp,
		online: current.online,
		goal: current.goal,
		schedule: current.schedule,
		trigger: trigger ? (trigger.kind === 'none' ? undefined : trigger) : current.trigger,
		...rest,
		avatar: {
			...current.avatar,
			...(color ? { from: color, to: color, angle: 0 } : {}),
			...(shadow ? { shadow } : {}),
			...(image ? { image, file: undefined } : {}),
		},
	});
	changed();
	return { name: saved.name, id: saved.id };
}
