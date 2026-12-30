import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { profileTool } from '../../../../../src/main/agent/tools/assistant/profile';
import { agentLocation } from '../../../../../src/main/shared/agent_location';

const previous = process.env.KUCEDR_E2E_DATA_ROOT;
let base: string;

beforeEach(() => {
	base = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-profile-tool-'));
	process.env.KUCEDR_E2E_DATA_ROOT = base;
});

afterEach(() => {
	process.env.KUCEDR_E2E_DATA_ROOT = previous;
	fs.rmSync(base, { recursive: true, force: true });
});

it('ends the first setup only once every profile has content', async () => {
	const bootstrap = path.join(agentLocation(), 'BOOTSTRAP.md');
	fs.mkdirSync(path.dirname(bootstrap), { recursive: true });
	fs.writeFileSync(bootstrap, 'Ask the user.');
	await profileTool.run({ action: 'write', kind: 'soul', content: '- **Tone:** Calm' });
	await expect(profileTool.run({ action: 'complete' })).rejects.toThrow('Complete identity, user before finishing bootstrap.');
	expect(fs.existsSync(bootstrap)).toBe(true);

	await profileTool.run({ action: 'write', kind: 'identity', content: '- **Name:** Ada' });
	await profileTool.run({ action: 'write', kind: 'user', content: '- **Name:** Alice' });
	await expect(profileTool.run({ action: 'complete' })).resolves.toEqual({ completed: true });
	expect(fs.existsSync(bootstrap)).toBe(false);
	expect(profileTool.access!({ action: 'complete' })).toEqual({ write: [bootstrap], managed: true });
});

it.each([
	[{ action: 'read' }, 'read needs kind'],
	[{ action: 'write', content: 'x' }, 'write needs kind'],
	[{ action: 'write', kind: 'user' }, 'write needs content'],
])('refuses %j', async (input, message) => {
	await expect(profileTool.run(input)).rejects.toThrow(message);
});
