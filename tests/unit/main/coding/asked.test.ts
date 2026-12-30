import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CodingSessions } from '../../../../src/main/coding/background';
import type { Coder } from '../../../../src/main/coding/coding';
import type { CodingResponseEvent } from '../../../../src/shared/coding_types';

const root = mkdtempSync(path.join(os.tmpdir(), 'coding-asked-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

it('shows under Activity what a coding agent wants to do and why', async () => {
	let tell!: (event: object) => void;
	const coder = {
		signedInHarnesses: () => [{ id: 'codex', type: 'codex', name: 'Codex' }],
		getSettings: () => ({ runtime: 'codex', modelId: 'model', thinkingLevel: 'medium', toolMode: 'coding' }),
		send: (_owner: number, runId: string, _request: unknown, emit: (event: CodingResponseEvent) => void) => {
			tell = (event) => emit({ ...event, runId, projectId: 'p', sessionId: 's' } as CodingResponseEvent);
			tell({ type: 'status', status: 'started' });
			return new Promise(() => undefined);
		},
	};
	const sessions = new CodingSessions(coder as unknown as Coder, path.join(root, 'activity.json'));
	await sessions.start('chat', { folder: root, task: 'one', workspaceId: 'w' });
	const asked: [object, string][] = [
		[{ command: 'npm i', reason: 'network access: evil.example' }, 'npm i · network access: evil.example'],
		[{ command: ['git', 'push'] }, 'git push'],
		[{ path: 'a.ts', reason: 'write access to /etc' }, 'a.ts · write access to /etc'],
		[{ reason: 'read access to /keys' }, 'read access to /keys'],
		[{ other: 1 }, '{"other":1}'],
	];
	for (const [index, [input]] of asked.entries()) tell({ type: 'interaction', requestId: `q${index}`, kind: 'permission', toolName: 'command', input });
	expect(sessions.activity().approvals.map(({ summary }) => summary)).toEqual(asked.map(([, summary]) => summary));
});
