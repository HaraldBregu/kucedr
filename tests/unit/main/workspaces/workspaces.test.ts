import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createWorkspace } from '../../../../src/main/workspaces/create';
import { workspacesFile } from '../../../../src/main/workspaces/file';
import { workspaceFolder } from '../../../../src/main/workspaces/folder';
import { setWorkspaceImage } from '../../../../src/main/workspaces/image';
import { workspaceImages } from '../../../../src/main/workspaces/images';
import { listWorkspaces } from '../../../../src/main/workspaces/list';
import { locateWorkspace } from '../../../../src/main/workspaces/locate';
import { setWorkspacePreset } from '../../../../src/main/workspaces/preset';
import { readWorkspaces } from '../../../../src/main/workspaces/read';
import { renameWorkspace } from '../../../../src/main/workspaces/rename';
import { resolveWorkspace } from '../../../../src/main/workspaces/resolve';
import { setWorkspaceRoute, workspaceRoute } from '../../../../src/main/workspaces/route';
import { setWorkspaceShape } from '../../../../src/main/workspaces/shape';
import { writeWorkspaces } from '../../../../src/main/workspaces/write';

const root = process.env.KUCEDR_E2E_DATA_ROOT;
let folder: string;
const at = (...names: string[]): string => path.join(folder, ...names);

beforeEach(() => {
	folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'kucedr-workspaces-')));
	process.env.KUCEDR_E2E_DATA_ROOT = at('data');
	for (const name of ['data', 'shop/inner', 'other']) mkdirSync(at(name), { recursive: true });
});

afterEach(() => {
	process.env.KUCEDR_E2E_DATA_ROOT = root;
	rmSync(folder, { recursive: true, force: true });
});

const info = (id: string) => listWorkspaces().find((entry) => entry.id === id)!;

it('refuses a folder that would open more than one project to its agents', () => {
	createWorkspace(at('shop'));
	expect(() => workspaceFolder(at('shop'))).toThrow('shop');
	expect(() => workspaceFolder(at('shop', 'inner'))).toThrow('shop');
	expect(() => workspaceFolder(folder)).toThrow();
	mkdirSync(at('outer', 'inner'), { recursive: true });
	createWorkspace(at('outer', 'inner'));
	expect(() => workspaceFolder(at('outer'))).toThrow('inner');
	expect(() => workspaceFolder(at('data'))).toThrow();
	mkdirSync(at('data', 'inside'));
	expect(() => workspaceFolder(at('data', 'inside'))).toThrow();
	expect(() => workspaceFolder(os.homedir())).toThrow();
	expect(() => workspaceFolder(path.dirname(os.homedir()))).toThrow();
	expect(() => workspaceFolder(path.parse(folder).root)).toThrow();
	expect(() => workspaceFolder(at('nothing'))).toThrow();
	writeFileSync(at('file'), '');
	expect(() => workspaceFolder(at('file'))).toThrow();
	symlinkSync(at('shop'), at('link'), 'junction');
	expect(() => workspaceFolder(at('link'))).toThrow('shop');
	expect(workspaceFolder(at('other'))).toBe(at('other'));
});

it('refuses a folder name that a sandbox would read as a pattern where it does', () => {
	const platform = process.platform;
	mkdirSync(at('a[b]'));
	try {
		Object.defineProperty(process, 'platform', { value: 'linux' });
		expect(() => workspaceFolder(at('a[b]'))).toThrow();
		Object.defineProperty(process, 'platform', { value: 'win32' });
		expect(workspaceFolder(at('a[b]'))).toBe(at('a[b]'));
	} finally {
		Object.defineProperty(process, 'platform', { value: platform });
	}
});

it('gives each workspace a name of its own', () => {
	mkdirSync(at('other', 'Shop'));
	mkdirSync(at('personal'));
	const { id } = createWorkspace(at('shop'));
	const second = createWorkspace(at('other', 'Shop'));
	expect([info(id).name, second.name, createWorkspace(at('personal')).name]).toEqual(['shop', 'Shop 2', 'personal 2']);
	expect(() => renameWorkspace(second.id, ' SHOP ')).toThrow();
	expect(() => renameWorkspace(second.id, 'personal')).toThrow();
	expect(() => renameWorkspace(second.id, '  ')).toThrow();
	renameWorkspace(second.id, ' Store ');
	renameWorkspace(second.id, 'store');
	expect(info(second.id).name).toBe('store');
});

it('goes back to the copy of before when the list of workspaces is damaged, and keeps the damaged file', () => {
	const { id } = createWorkspace(at('shop'));
	createWorkspace(at('other'));
	writeFileSync(workspacesFile(), '{"workspaces": [');
	expect(readWorkspaces().map((record) => record.id)).toEqual([id]);
	const files = readdirSync(path.dirname(workspacesFile()));
	const damaged = files.find((name) => name.includes('.damaged-'))!;
	expect(readFileSync(path.join(path.dirname(workspacesFile()), damaged), 'utf8')).toBe('{"workspaces": [');
	expect(readWorkspaces().map((record) => record.id)).toEqual([id]);
});

it('passes over an entry it cannot use and keeps the rest', () => {
	const { id } = createWorkspace(at('shop'));
	const { workspaces } = JSON.parse(readFileSync(workspacesFile(), 'utf8')) as { workspaces: object[] };
	writeFileSync(
		workspacesFile(),
		JSON.stringify({ workspaces: [null, { ...workspaces[0], id: '../../etc' }, { ...workspaces[0], folder: 'relative' }, { ...workspaces[0], preset: 99, shape: 'star' }] })
	);
	expect(readWorkspaces()).toEqual([{ ...workspaces[0], id }]);
	if (process.platform !== 'win32') expect(statSync(workspacesFile()).mode & 0o077).toBe(0);
});

it('says that a folder is gone and takes the place it moved to', () => {
	const { id } = createWorkspace(at('shop'));
	expect(info(id).missing).toBe(false);
	rmSync(at('shop'), { recursive: true });
	expect(info(id)).toMatchObject({ missing: true, folder: at('shop') });
	locateWorkspace(id, at('other'));
	expect(info(id)).toMatchObject({ missing: false, folder: at('other') });
	expect(() => locateWorkspace(id, at('data'))).toThrow();
	expect(() => locateWorkspace('gone', at('other'))).toThrow();
});

it('keeps the memory, knowledge and Library of a sealed case apart from the ones every other workspace shares', () => {
	const { id } = createWorkspace(at('shop'));
	const personal = resolveWorkspace('default');
	const open = resolveWorkspace(id);
	for (const place of ['memory', 'rag', 'library', 'sessions'] as const) expect(open[place]).toBe(personal[place]);
	expect([personal.partition, open.partition]).toEqual(['persist:agent-browser', `persist:agent-browser-${id}`]);
	expect([personal.browser, open.browser]).toEqual([at('data', 'browser'), at('data', 'browser', id)]);
	expect(open.case).toBeUndefined();
	writeWorkspaces(readWorkspaces().map((record) => ({ ...record, sealed: true })));
	const sealed = resolveWorkspace(id);
	for (const place of ['memory', 'rag', 'library'] as const) expect(sealed[place]).toBe(path.join(sealed.case!, place));
	expect(sealed.case).toBe(at('data', 'sealed', id));
});

it('takes a picture by what the file holds and removes the one before', () => {
	const { id } = createWorkspace(at('shop'));
	writeFileSync(at('a.txt'), Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(8)]));
	writeFileSync(at('b.png'), '<svg onload="alert(1)"/>');
	writeFileSync(at('big.png'), Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(5 * 1024 * 1024)]));
	setWorkspaceImage(id, at('a.txt'));
	const [picture] = readdirSync(workspaceImages());
	expect(picture).toMatch(/\.png$/);
	expect(info(id).image).toContain(picture);
	for (const refused of ['b.png', 'big.png']) expect(() => setWorkspaceImage(id, at(refused))).toThrow();
	expect(readdirSync(workspaceImages())).toEqual([picture]);
	setWorkspacePreset(id, 3);
	expect(readdirSync(workspaceImages())).toEqual([]);
	expect(info(id)).toMatchObject({ preset: 3 });
	expect(info(id)).not.toHaveProperty('image');
});

it('keeps the look of Personal beside the list, also when its file is damaged', () => {
	setWorkspacePreset('default', 4);
	setWorkspaceShape('default', 'hexagon');
	expect(info('default')).toMatchObject({ preset: 4, shape: 'hexagon' });
	expect(existsSync(workspacesFile())).toBe(false);
	const file = path.join(path.dirname(workspacesFile()), 'personal.json');
	writeFileSync(file, JSON.stringify({ preset: 'x', shape: 'square', image: '../../secret.png' }));
	expect(info('default')).toMatchObject({ shape: 'square' });
	expect(info('default')).not.toHaveProperty('image');
	expect(info('default')).not.toHaveProperty('preset');
	writeFileSync(file, 'not json');
	setWorkspaceShape('default', 'circle');
	expect(info('default')).not.toHaveProperty('shape');
});

it('connects a workspace directly until a known connection is chosen for it', () => {
	const { id } = createWorkspace(at('shop'));
	expect(workspaceRoute(id)).toBe('direct');
	setWorkspaceRoute(id, 'tor');
	expect([info(id).route, workspaceRoute('default')]).toEqual(['tor', 'direct']);
	expect(() => setWorkspaceRoute(id, 'elsewhere' as never)).toThrow();
	setWorkspaceRoute(id, 'direct');
	writeFileSync(path.join(path.dirname(workspacesFile()), 'routes.json'), JSON.stringify({ [id]: 'elsewhere' }));
	expect(workspaceRoute(id)).toBe('direct');
});
