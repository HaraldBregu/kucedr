import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { authorizedPaths } from '../../../../../src/main/agent/permissions/access';
import { captureAccess } from '../../../../../src/main/agent/permissions/capture_access';
import { authorizeFilePath } from '../../../../../src/main/agent/files/authorize';
import { writeAuthorizedFile } from '../../../../../src/main/agent/files/write';
import { readTool } from '../../../../../src/main/agent/tools/core/read';
import { applyPatchTool } from '../../../../../src/main/agent/tools/core/patch';

let directory: string;
beforeEach(() => { directory = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'agent-file-access-'))); });
afterEach(() => fs.rmSync(directory, { recursive: true, force: true }));

it('rejects filesystem execution without a captured grant', async () => {
	await expect(readTool.run({ path: path.join(directory, 'missing') })).rejects.toThrow('approved operation');
});

it('refuses to overwrite a file created while approval was pending', async () => {
	const target = path.join(directory, 'new.txt');
	const grants = captureAccess([target]);
	fs.writeFileSync(target, 'keep');
	await expect(authorizedPaths.run(grants, () => writeAuthorizedFile(target, 'replace'))).rejects.toThrow('changed after authorization');
	expect(fs.readFileSync(target, 'utf8')).toBe('keep');
});

it('rejects a replaced directory that redirects an approved read', async () => {
	const allowed = path.join(directory, 'allowed');
	const outside = path.join(directory, 'outside');
	fs.mkdirSync(allowed);
	fs.mkdirSync(outside);
	fs.writeFileSync(path.join(allowed, 'file'), 'allowed');
	fs.writeFileSync(path.join(outside, 'file'), 'private');
	const target = path.join(allowed, 'file');
	const grants = captureAccess([target]);
	fs.renameSync(allowed, `${allowed}-before`);
	fs.symlinkSync(outside, allowed, 'dir');
	await expect(authorizedPaths.run(grants, () => readTool.run({ path: target }))).rejects.toThrow('approved operation');
});

it('creates an approved missing file exclusively and reads its contents', async () => {
	const target = path.join(directory, 'new.txt');
	await authorizedPaths.run(captureAccess([target]), () => writeAuthorizedFile(target, 'new'));
	await expect(authorizedPaths.run(captureAccess([target]), () => readTool.run({ path: target }))).resolves.toBe('new');
	expect(fs.readdirSync(directory)).toEqual(['new.txt']);
});

it('keeps the rights of a file it changes', async () => {
	const target = path.join(directory, 'run.sh');
	fs.writeFileSync(target, 'old');
	fs.chmodSync(target, 0o750);
	await authorizedPaths.run(captureAccess([target]), () => writeAuthorizedFile(target, 'new'));
	expect(fs.statSync(target).mode & 0o777).toBe(0o750);
});

it('keeps what someone saved while the new content was being written', async () => {
	const target = path.join(directory, 'existing');
	fs.writeFileSync(target, 'before');
	const { signal } = new AbortController();
	signal.throwIfAborted = () => {
		if (fs.readdirSync(directory).length > 1) fs.writeFileSync(target, 'saved by the user');
	};
	await expect(authorizedPaths.run(captureAccess([target]), () => writeAuthorizedFile(target, 'replace', signal))).rejects.toThrow('changed after authorization');
	expect(fs.readFileSync(target, 'utf8')).toBe('saved by the user');
	expect(fs.readdirSync(directory)).toEqual(['existing']);
});

it('includes every executable patch header in permission targets', () => {
	const first = path.join(directory, 'first');
	const second = path.join(directory, 'second');
	const input = `*** Begin Patch\n*** Add File: ${first}\n+one\n\u00a0*** Add File: ${second}\n+two\n*** End Patch`;
	expect(applyPatchTool.access?.({ input }).write).toEqual([first, second]);
});

it('rejects a changed file identity before an edit can execute', () => {
	const target = path.join(directory, 'existing');
	fs.writeFileSync(target, 'before');
	const grants = captureAccess([target]);
	fs.renameSync(target, `${target}-before`);
	fs.writeFileSync(target, 'after');
	expect(() => authorizedPaths.run(grants, () => authorizeFilePath(target))).toThrow('changed after authorization');
});

it('rejects in-place edits made while file approval is pending', async () => {
	const target = path.join(directory, 'existing');
	fs.writeFileSync(target, 'before');
	const grants = captureAccess([target]);
	fs.writeFileSync(target, 'changed content');
	await expect(authorizedPaths.run(grants, () => writeAuthorizedFile(target, 'replace'))).rejects.toThrow('changed after authorization');
	expect(fs.readFileSync(target, 'utf8')).toBe('changed content');
});
