import { realpathSync, mkdtempSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

jest.mock('../../../../src/main/workspaces/current', () => ({
	currentWorkspace: () => {
		throw new Error('No workspace is bound to this call.');
	},
}));
jest.mock('../../../../src/main/coding/version', () => ({ packageVersion: jest.fn() }));
jest.mock('../../../../src/main/coding/harnesses', () => ({
	codingHarnesses: () => [{
		info: { id: 'codex', name: 'Codex', provider: { id: 'openai-codex', name: 'OpenAI Codex' } },
		protocol: 'app-server',
		authentication: 'oauth2',
		credentialKey: 'codex:openai',
	}],
}));

import { Coding } from '../../../../src/main/coding/coding';
import { CoderSessions } from '../../../../src/main/coding/sessions';
import type { CodingSettings } from '../../../../src/shared/coding_types';
import type { CodingProjectStore } from '../../../../src/main/coding/projects';
import type { CodingStore } from '../../../../src/main/coding/store';

const settings: CodingSettings = {
	runtime: 'codex',
	providerId: 'openai-codex',
	modelId: 'model-a',
	thinkingLevel: 'medium',
	toolMode: 'coding',
};

it('approves in Full access and after Allow when no workspace is bound to the approval', async () => {
	const directory = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'coder-approval-')));
	const projectDirectory = path.join(directory, 'project');
	mkdirSync(projectDirectory);
	const project = { id: 'project', name: 'Project', directory: projectDirectory, available: true, kind: 'external' as const, createdAt: '', lastOpenedAt: '' };
	const store = { get: jest.fn(() => settings), set: jest.fn() };
	const answers: boolean[] = [];
	const coding = new Coding({
		store: store as unknown as CodingStore,
		projects: { get: () => project, list: () => [project], add: () => project, touch: jest.fn() } as unknown as CodingProjectStore,
		credentials: { get: () => undefined, set: jest.fn() },
		sessions: new CoderSessions(path.join(directory, 'sessions')),
		harnesses: {
			codex: {
				run: async (_, context) => {
					answers.push((await context.approve({ toolName: 'bash', input: { command: 'ls' } })).approved);
					return '';
				},
				listModels: async () => ({ providers: [] }),
			},
		},
	});
	store.get.mockReturnValue({ ...settings, toolMode: 'auto' });
	await coding.send(3, 'run-auto', { projectId: 'project', mode: 'agent', input: 'List' }, () => {});
	store.get.mockReturnValue(settings);
	await coding.send(3, 'run-ask', { projectId: 'project', mode: 'agent', input: 'List' }, (event) => {
		if (event.type === 'interaction') coding.respond('run-ask', event.requestId, { approved: true }, 3);
	});
	expect(answers).toEqual([true, true]);
});
