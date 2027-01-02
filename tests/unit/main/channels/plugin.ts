import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const channelManifest = {
	title: 'Phone',
	description: 'Reaches the agent from Phone.',
	version: '1.0.0',
	entry: 'index.mjs',
	hosts: ['api.phone.example'],
	carries: ['text'],
	limits: { text: 4000 },
	settings: {
		inputSchema: {
			type: 'object',
			properties: { token: { type: 'string', title: 'Bot token', format: 'password' }, name: { type: 'string', title: 'Name' } },
			required: ['token'],
		},
	},
};

// Installs a plugin that brings a channel into a data folder.
export function installChannel(data: string, id: string, channel: Record<string, unknown> = channelManifest, version = '1.0.0'): string {
	const directory = path.join(data, 'plugins', id);
	mkdirSync(path.join(directory, 'channels'), { recursive: true });
	writeFileSync(
		path.join(directory, 'manifest.json'),
		JSON.stringify({ schemaVersion: 5, id, title: 'Phone', version, description: 'Phone', author: 'Kucedr' })
	);
	writeFileSync(path.join(directory, 'channels', 'manifest.json'), JSON.stringify(channel));
	writeFileSync(path.join(directory, 'channels', 'index.mjs'), '');
	return path.join(directory, 'channels');
}
