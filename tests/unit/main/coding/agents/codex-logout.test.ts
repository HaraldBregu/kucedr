import { chmodSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { turn } from './turn';

let mockProgram = '';
jest.mock('../../../../../src/main/coding/agents/installed', () => ({ installed: () => mockProgram }));

import agent from '../../../../../src/main/coding/agents/codex';

const { root, home, clean } = turn();
const install = (script: string): void => {
	mockProgram = path.join(root, 'codex');
	writeFileSync(mockProgram, `#!/bin/sh\n${script}\n`);
	chmodSync(mockProgram, 0o755);
};

afterAll(clean);

it.each([
	['echo "The keychain is locked." >&2; exit 1', /^The keychain is locked\.$/],
	['exit 1', /^Codex could not sign out\.$/],
])('says why a sign-out failed: %s', async (script, reason) => {
	install(script);
	await expect(agent.logout!(home)).rejects.toThrow(reason);
});

it('is done when Codex signed out', async () => {
	install('test "$1" = logout');
	await expect(agent.logout!(home)).resolves.toBeUndefined();
});
