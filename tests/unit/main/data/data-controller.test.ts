import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DataController } from '../../../../src/main/data/data_controller';
import { ragJob } from '../../../../src/main/agent/knowledge/rag/job';
import { buildWorkspace } from '../../../../src/main/workspaces/build';

const sessionId = '11111111-1111-4111-8111-111111111111';

it('prevents an active background index from republishing data during a purge', async () => {
	const controller = new DataController({
		config: { location: '/tmp', workspace: buildWorkspace('default', '/', '/tmp') },
		listSessions: () => [],
		deleteSession: jest.fn(),
	});
	const scope = {
		kind: 'rag' as const,
		mode: 'remote_all_namespaces' as const,
		indexName: 'knowledge-base',
	};
	const preview = await controller.previewPurge(scope);
	ragJob().running = true;
	try {
		await expect(controller.purge(scope, preview.confirmationId)).rejects.toThrow(
			'Cancel Knowledge indexing'
		);
	} finally {
		ragJob().running = false;
	}
});

it('exports and purges memory only after a matching one-use preview', async () => {
	const root = await fs.mkdtemp(path.join(os.tmpdir(), 'kucedr-data-memory-'));
	const workspace = path.join(root, 'workspace');
	const memoryFile = path.join(root, 'memory', 'MEMORY.md');
	const previousDataRoot = process.env.KUCEDR_E2E_DATA_ROOT;
	process.env.KUCEDR_E2E_DATA_ROOT = root;
	await fs.mkdir(workspace, { recursive: true });
	await fs.mkdir(path.dirname(memoryFile), { recursive: true });
	await fs.writeFile(
		memoryFile,
		'# Memory\n\n- [memory-1234567890abcdef] Prefers concise answers\n',
		'utf8'
	);
	const controller = new DataController({
		config: { location: workspace, workspace: buildWorkspace('default', root, workspace) },
		listSessions: () => [],
		deleteSession: jest.fn(),
		memory: { clear: jest.fn(() => fs.writeFile(memoryFile, '', 'utf8')) },
	});
	const scope = { kind: 'memory' as const };
	const preview = await controller.previewPurge(scope);
	const exportPath = path.join(root, 'memory-export.json');

	const exported = await controller.export(scope, exportPath);
	const archive = JSON.parse(await fs.readFile(exportPath, 'utf8'));
	const memory = Buffer.from(archive.files[0].data, 'base64').toString('utf8');
	expect(exported).toEqual(expect.objectContaining({ files: 1, scope }));
	expect(memory).toContain('Prefers concise answers');
	await expect(controller.purge(scope, preview.confirmationId)).resolves.toEqual(
		expect.objectContaining({ remoteDataDeleted: false, scope })
	);
	expect(await fs.readFile(memoryFile, 'utf8')).not.toContain('Prefers concise answers');
	await expect(controller.purge(scope, preview.confirmationId)).rejects.toThrow(
		'confirmation is missing'
	);
	await fs.rm(root, { recursive: true, force: true });
	if (previousDataRoot === undefined) delete process.env.KUCEDR_E2E_DATA_ROOT;
	else process.env.KUCEDR_E2E_DATA_ROOT = previousDataRoot;
});

it('exports and deletes only explicitly listed sessions through the agent lock boundary', async () => {
	const root = await fs.mkdtemp(path.join(os.tmpdir(), 'kucedr-data-sessions-'));
	const workspace = path.join(root, 'workspace');
	const sessionDirectory = path.join(root, 'sessions', sessionId);
	await fs.mkdir(sessionDirectory, { recursive: true });
	await fs.writeFile(path.join(sessionDirectory, 'messages.json'), '[{"role":"user"}]\n', 'utf8');
	const deleteSession = jest.fn(async (id: string) => {
		await fs.rm(path.join(root, 'sessions', id), { recursive: true, force: true });
	});
	const controller = new DataController({
		config: { location: workspace, workspace: buildWorkspace('default', root, workspace) },
		listSessions: () => [{ id: sessionId, title: 'Session', createdAtMs: 1 }],
		deleteSession,
	});
	const scope = { kind: 'sessions' as const, sessionIds: [sessionId] };
	const preview = await controller.previewPurge(scope);
	const exportPath = path.join(root, 'sessions-export.json');

	await controller.export(scope, exportPath);
	const archive = JSON.parse(await fs.readFile(exportPath, 'utf8'));
	expect(archive.files[0].path).toBe(`sessions/${sessionId}/messages.json`);
	await controller.purge(scope, preview.confirmationId);
	expect(deleteSession).toHaveBeenCalledWith(sessionId);
	await expect(fs.stat(sessionDirectory)).rejects.toMatchObject({ code: 'ENOENT' });
	await fs.rm(root, { recursive: true, force: true });
});

it('exportAll includes app settings and provider state but never the vault key', async () => {
	const root = await fs.mkdtemp(path.join(os.tmpdir(), 'kucedr-data-all-'));
	const previousDataRoot = process.env.KUCEDR_E2E_DATA_ROOT;
	process.env.KUCEDR_E2E_DATA_ROOT = root;
	const workspace = path.join(root, 'workspace');
	await fs.mkdir(workspace, { recursive: true });
	await fs.mkdir(path.join(root, 'settings', 'images'), { recursive: true });
	await fs.mkdir(path.join(root, 'providers'), { recursive: true });
	await fs.writeFile(path.join(root, 'settings', 'vault.json'), '{ "enabled": true }\n', 'utf8');
	await fs.writeFile(path.join(root, 'settings', 'app.json'), '{ "language": "en" }\n', 'utf8');
	await fs.writeFile(path.join(root, 'settings', 'images', 'pic.png'), 'png', 'utf8');
	await fs.writeFile(path.join(root, 'providers', 'settings.json'), '{ "models": [] }\n', 'utf8');
	const controller = new DataController({
		config: { location: workspace, workspace: buildWorkspace('default', root, workspace) },
		listSessions: () => [],
		deleteSession: jest.fn(),
	});
	const exportPath = path.join(root, 'all-export.json');

	await controller.exportAll(exportPath);
	const archive = JSON.parse(await fs.readFile(exportPath, 'utf8'));
	const paths = archive.files.map((file: { path: string }) => file.path);
	expect(paths).toContain('settings/app.json');
	expect(paths).toContain('settings/images/pic.png');
	expect(paths).toContain('providers/settings.json');
	expect(paths).not.toContain('settings/vault.json');
	expect(archive.remoteDataIncluded).toBe(false);
	await fs.rm(root, { recursive: true, force: true });
	if (previousDataRoot === undefined) delete process.env.KUCEDR_E2E_DATA_ROOT;
	else process.env.KUCEDR_E2E_DATA_ROOT = previousDataRoot;
});
