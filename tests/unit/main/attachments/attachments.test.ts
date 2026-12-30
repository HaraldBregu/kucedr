import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'kucedr-attachments-')));
process.env.KUCEDR_E2E_DATA_ROOT = root;
const chat = 'aaaaaaaa-1111-4111-8111-111111111111';
const other = 'bbbbbbbb-1111-4111-8111-111111111111';
const sessions = path.join(root, 'sessions');
const mine = path.join(root, 'mine');

const modules = () => ({
	...(jest.requireActual<typeof import('../../../../src/main/attachments/clear')>('../../../../src/main/attachments/clear')),
	...(jest.requireActual<typeof import('../../../../src/main/attachments/drop')>('../../../../src/main/attachments/drop')),
	...(jest.requireActual<typeof import('../../../../src/main/attachments/folder')>('../../../../src/main/attachments/folder')),
	...(jest.requireActual<typeof import('../../../../src/main/attachments/hold')>('../../../../src/main/attachments/hold')),
	...(jest.requireActual<typeof import('../../../../src/main/attachments/pick')>('../../../../src/main/attachments/pick')),
	...(jest.requireActual<typeof import('../../../../src/main/attachments/readable')>('../../../../src/main/attachments/readable')),
	...(jest.requireActual<typeof import('../../../../src/main/attachments/release')>('../../../../src/main/attachments/release')),
	...(jest.requireActual<typeof import('../../../../src/main/attachments/save')>('../../../../src/main/attachments/save')),
});
let app: ReturnType<typeof modules>;
const start = (): void => jest.isolateModules(() => void (app = modules()));
const own = (name: string): string => {
	const file = path.join(mine, name);
	mkdirSync(mine, { recursive: true });
	writeFileSync(file, name);
	return file;
};
const says = (id: string, ...files: string[]): void => {
	mkdirSync(path.join(sessions, id), { recursive: true });
	writeFileSync(
		path.join(sessions, id, 'messages.json'),
		JSON.stringify([{ role: 'user', content: [{ type: 'text', text: 'Look' }, ...files.map((file) => ({ type: 'text_file', path: file, name: path.basename(file), text: '' }))] }])
	);
};
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 20));
const gone = async (file: string): Promise<void> => {
	for (let tries = 0; existsSync(file) && tries < 200; tries += 1) await settle();
};

beforeEach(() => {
	for (const entry of ['sessions', 'attachments', 'settings', 'mine']) rmSync(path.join(root, entry), { recursive: true, force: true });
	start();
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

it('reads only what the user picked and what lies in an open folder', () => {
	const picked = own('picked.txt');
	const secret = own('secret.txt');
	const library = path.join(root, 'library');
	mkdirSync(library, { recursive: true });
	writeFileSync(path.join(library, 'a.txt'), 'a');
	symlinkSync(secret, path.join(library, 'linked.txt'));
	app.pickFile(picked);

	expect(app.readable(picked, [library])).toBe(true);
	expect(app.readable(path.join(library, 'a.txt'), [library])).toBe(true);
	for (const file of [secret, library, path.join(library, 'linked.txt'), path.join(library, '..', 'mine', 'secret.txt'), `${library}-other/a.txt`]) expect([file, app.readable(file, [library])]).toEqual([file, false]);
});

it('remembers picked files after a restart and starts over when the list is damaged', () => {
	const picked = own('picked.txt');
	app.pickFile(picked);
	start();
	expect(app.readable(picked, [])).toBe(true);

	writeFileSync(path.join(root, 'settings', 'picked-files.json'), '{"a":');
	start();
	expect(app.readable(picked, [])).toBe(false);
});

it('forgets the files picked longest ago once there are too many', () => {
	const files = Array.from({ length: 1000 }, (_, index) => path.join(mine, `${index}.txt`));
	mkdirSync(path.join(root, 'settings'), { recursive: true });
	writeFileSync(path.join(root, 'settings', 'picked-files.json'), JSON.stringify(files));
	start();
	app.pickFile(files[0]);
	app.pickFile(path.join(mine, 'new.txt'));

	expect([files[0], files[1], files[2], path.join(mine, 'new.txt')].map((file) => app.readable(file, []))).toEqual([true, false, true, true]);
});

it('keeps a pasted file inside its own folder whatever it is called', async () => {
	const file = await app.saveAttachment('../../../settings/bots.json', Buffer.from('x'), chat);
	const loose = await app.saveAttachment('a.txt', Buffer.from('y'), '../../settings');

	expect(path.basename(file)).toBe('bots.json');
	expect(path.relative(path.join(app.attachmentsFolder(), chat), file).startsWith('..')).toBe(false);
	expect(path.relative(app.attachmentsFolder(), loose).split(path.sep)).toHaveLength(2);
	expect(readFileSync(loose, 'utf8')).toBe('y');
});

it('deletes only its own copies, never the file of the user', async () => {
	const copy = await app.saveAttachment('a.txt', Buffer.from('x'), chat);
	const original = own('a.txt');
	symlinkSync(mine, path.join(app.attachmentsFolder(), 'linked'));

	await app.dropAttachment(copy);
	await app.dropAttachment(original);
	await app.dropAttachment(path.join(app.attachmentsFolder(), 'linked', 'a.txt'));
	await app.dropAttachment(app.attachmentsFolder());

	expect(existsSync(copy)).toBe(false);
	expect(existsSync(path.dirname(copy))).toBe(false);
	expect(readFileSync(original, 'utf8')).toBe('a.txt');
});

it('forgets the files of a deleted chat but not the ones another chat or a draft still needs', async () => {
	const [alone, shared, drafted] = ['alone.txt', 'shared.txt', 'drafted.txt'].map(own);
	const copy = await app.saveAttachment('copy.txt', Buffer.from('x'), chat);
	for (const file of [alone, shared, drafted]) app.pickFile(file);
	says(chat, alone, shared, drafted, copy);
	says(other, shared);
	app.holdFiles({ [other]: [drafted] });

	app.releaseAttachments(chat, sessions);
	await gone(copy);

	expect([alone, shared, drafted].map((file) => app.readable(file, []))).toEqual([false, true, true]);
	expect(existsSync(copy)).toBe(false);
	expect([alone, shared, drafted].every(existsSync)).toBe(true);
	start();
	expect([alone, shared, drafted].map((file) => app.readable(file, []))).toEqual([false, true, true]);
});

it('waits with forgetting until the window said what is in its drafts', () => {
	const [kept, lost] = ['kept.txt', 'lost.txt'].map(own);
	for (const file of [kept, lost]) app.pickFile(file);
	says(chat, kept, lost);

	app.releaseAttachments(chat, sessions);
	expect([kept, lost].map((file) => app.readable(file, []))).toEqual([true, true]);
	app.holdFiles({ [chat]: [lost], [other]: [kept] });
	expect([kept, lost].map((file) => app.readable(file, []))).toEqual([true, false]);
});

it('clears the copies of an emptied chat but for its draft', async () => {
	const sent = await app.saveAttachment('sent.txt', Buffer.from('x'), chat);
	const draft = await app.saveAttachment('draft.txt', Buffer.from('y'), chat);
	app.clearAttachments(chat);
	await settle();
	expect(existsSync(sent)).toBe(true);

	app.holdFiles({ [chat]: [draft] });
	app.clearAttachments(chat);
	await gone(sent);
	expect([existsSync(sent), existsSync(draft)]).toEqual([false, true]);
});
