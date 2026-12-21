import { mkdtemp, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { profileTool } from '../../../../src/main/agent/tools/assistant/profile';
import { workspacePath } from '../../../../src/main/agent/system/system_workspace_path';
import { buildWorkspace } from '../../../../src/main/workspaces/build';

it('creates soul and user profiles only through the profile tool', async () => {
	const root = await mkdtemp(path.join(os.tmpdir(), 'kucedr-profiles-'));
	const previous = process.env.KUCEDR_E2E_DATA_ROOT;
	process.env.KUCEDR_E2E_DATA_ROOT = root;
	try {
		const config = {
			location: path.join(root, 'workspace'),
			workspace: buildWorkspace('default', root, path.join(root, 'workspace')),
		};
		const workspace = workspacePath(config);
		const bootstrap = path.join(workspace, 'BOOTSTRAP.md');
		for (const [kind, content] of [
			['soul', '- **Tone:** Calm\n- **Boundaries:** Respect privacy'],
			['user', '- **Name:** Alice\n- **Timezone:** Europe/Rome'],
		] as const) {
			const target = path.join(root, 'system', `${kind.toUpperCase()}.md`);
			expect(await profileTool.run({ action: 'read', kind })).toBeNull();
			await expect(readFile(target)).rejects.toMatchObject({ code: 'ENOENT' });
			await profileTool.run({ action: 'write', kind, content });
			expect(await profileTool.run({ action: 'read', kind })).toEqual(content);
			expect(await readFile(target, 'utf8')).toBe(`${content}\n`);
			await expect(readFile(path.join(root, kind, `${kind.toUpperCase()}.md`))).rejects.toMatchObject({ code: 'ENOENT' });
			await rm(target);
			expect(await profileTool.run({ action: 'read', kind })).toBeNull();
			await expect(readFile(target)).rejects.toMatchObject({ code: 'ENOENT' });
			await expect(
				readFile(path.join(workspace, `${kind.toUpperCase()}.md`))
			).rejects.toMatchObject({ code: 'ENOENT' });
		}
		await expect(profileTool.run({ action: 'write', kind: 'soul', content: '' })).rejects.toThrow();
		await expect(profileTool.run({ action: 'write', kind: 'user', content: '' })).rejects.toThrow();
		await rm(bootstrap);
		await profileTool.run({ action: 'write', kind: 'user', content: '- **Name:** Alice' });
		workspacePath(config);
		await expect(readFile(bootstrap)).rejects.toMatchObject({ code: 'ENOENT' });
	} finally {
		if (previous === undefined) delete process.env.KUCEDR_E2E_DATA_ROOT;
		else process.env.KUCEDR_E2E_DATA_ROOT = previous;
		await rm(root, { recursive: true, force: true });
	}
});
