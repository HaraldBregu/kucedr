import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

interface App {
	getVault(): { enabled: boolean; available: boolean; notice: boolean };
	setVault(next: unknown): unknown;
	resumeVault(): void;
	sealRestored(): void;
	registerVaultHook(hook: () => void): void;
	enableVaultOnFreshInstall(): void;
	isVaultLocked(): boolean;
	seal(content: string): Buffer;
	unseal(raw: Buffer): Buffer;
	unsealLine(line: string): string;
	safeStorage: { isEncryptionAvailable: jest.Mock; encryptString: jest.Mock };
}

const WHOLE = [
	'sessions/chat/session.json',
	'system/IDENTITY.md',
	'system/SOUL.md',
	'system/USER.md',
	'settings/mask.json',
	'settings/picked-files.json',
	'settings/board.json',
	'attachments/chat/photo.png',
	'attachments/chat/.note.txt',
	'logs/runs/run.json',
	'browser/default/history.json',
	'browser/default/passwords.json',
	'browser/default/passwords.json.bak',
	'coder/sessions/activity.json',
	'coder/sessions/records/chat.json',
	'coder/workspaces/shop/sessions/chat.json',
];
const LINES = ['sessions/chat/run.jsonl', 'settings/permission-uses.jsonl', 'logs/events/day.jsonl', 'coder/sessions/records/chat.jsonl', 'coder/workspaces/shop/sessions/chat.jsonl'];
const OTHERS = ['settings/models.json', 'system/BOOTSTRAP.md', 'browser/default/state.json', 'coder/sessions/index.json', 'coder/workspaces/shop/list.json', 'sessions/.draft'];
const root = process.env.KUCEDR_E2E_DATA_ROOT;
let data: string;

// One start of the app, which reads settings/vault.json as its modules load.
function start(): App {
	let app!: App;
	jest.isolateModules(() => {
		app = {
			...jest.requireActual<typeof import('../../../../src/main/vault/state')>('../../../../src/main/vault/state'),
			...jest.requireActual<typeof import('../../../../src/main/vault/fresh')>('../../../../src/main/vault/fresh'),
			...jest.requireActual<typeof import('../../../../src/main/vault/locked')>('../../../../src/main/vault/locked'),
			...jest.requireActual<typeof import('../../../../src/main/vault/seal')>('../../../../src/main/vault/seal'),
			...jest.requireActual<typeof import('../../../../src/main/vault/unseal')>('../../../../src/main/vault/unseal'),
			...jest.requireActual<typeof import('../../../../src/main/vault/unseal_line')>('../../../../src/main/vault/unseal_line'),
			safeStorage: jest.requireActual<App>('electron').safeStorage,
		};
	});
	return app;
}

const at = (file: string): string => path.join(data, file);
const text = (file: string): string => readFileSync(at(file), 'utf8');
const words = (file: string): string => (LINES.includes(file) ? `{"a":"${file}"}\n{"b":1}\n` : `words of ${file}`);
const plain = (files: string[]): string[] => files.filter((file) => text(file) === words(file));
const saved = (): Record<string, unknown> => JSON.parse(text('settings/vault.json'));
const write = (file: string, content: string | Buffer): void => {
	mkdirSync(path.dirname(at(file)), { recursive: true });
	writeFileSync(at(file), content);
};

beforeEach(() => {
	data = mkdtempSync(path.join(os.tmpdir(), 'kucedr-vault-state-'));
	process.env.KUCEDR_E2E_DATA_ROOT = data;
});

afterEach(() => {
	jest.restoreAllMocks();
	process.env.KUCEDR_E2E_DATA_ROOT = root;
	rmSync(data, { recursive: true, force: true });
});

it('seals every file that holds what the user wrote or did, no other, and gives the same files back', () => {
	const all = [...WHOLE, ...LINES, ...OTHERS];
	const day = new Date('2026-12-01T12:00:00.000Z');
	for (const file of all) write(file, words(file));
	for (const file of all) {
		chmodSync(at(file), 0o600);
		utimesSync(at(file), day, day);
	}
	utimesSync(at('sessions/chat'), day, day);
	const app = start();

	app.setVault(true);
	expect(plain(all)).toEqual(OTHERS);
	expect(WHOLE.map((file) => app.unseal(readFileSync(at(file))).toString())).toEqual(WHOLE.map(words));
	expect(LINES.map((file) => text(file).split('\n').map(app.unsealLine).join('\n'))).toEqual(LINES.map(words));
	for (const file of ['sessions/chat', ...all]) expect([file, statSync(at(file)).mtime]).toEqual([file, day]);
	if (process.platform !== 'win32') expect(all.filter((file) => (statSync(at(file)).mode & 0o777) !== 0o600)).toEqual([]);

	app.setVault(false);
	expect(plain(all)).toEqual(all);
	expect(statSync(at('sessions/chat')).mtime).toEqual(day);
});

it('keeps a damaged file as it is, says which, and converts the rest', () => {
	const warned = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
	const app = start();
	app.setVault(true);
	const damaged = app.seal('lost');
	damaged[damaged.length - 1] ^= 1;
	write('sessions/a/session.json', damaged);
	write('sessions/a/run.jsonl', `v1:${damaged.toString('base64')}\n`);
	write('sessions/b/session.json', app.seal('kept'));

	app.setVault(false);
	expect(readFileSync(at('sessions/a/session.json'))).toEqual(damaged);
	expect(text('sessions/a/run.jsonl')).toBe(`v1:${damaged.toString('base64')}\n`);
	expect(text('sessions/b/session.json')).toBe('kept');
	expect(warned.mock.calls.map(([line]) => line).sort()).toEqual(['run.jsonl', 'session.json'].map((name) => expect.stringContaining(at(`sessions/a/${name}`))));
	expect(saved().pending).toBeUndefined();
});

it('keeps its key when it is turned off and on again', () => {
	const app = start();
	app.setVault(true);
	const { key } = saved();
	const sealed = app.seal('words');
	app.setVault(false);
	expect(saved()).toEqual({ enabled: false, key });
	app.setVault(true);
	expect(saved()).toEqual({ enabled: true, key });
	expect(start().unseal(sealed).toString()).toBe('words');
});

it('is not turned on without the keystore of the system', () => {
	write('sessions/chat/session.json', 'words');
	const app = start();
	app.safeStorage.isEncryptionAvailable.mockReturnValue(false);
	expect(() => app.setVault(true)).toThrow();
	expect(() => app.setVault('yes')).toThrow('Invalid encryption setting.');
	expect(app.getVault()).toEqual({ enabled: false, available: false, notice: false });
	expect(app.safeStorage.encryptString).not.toHaveBeenCalled();
	expect(existsSync(at('settings/vault.json'))).toBe(false);
	expect(text('sessions/chat/session.json')).toBe('words');
});

it('changes nothing while its saved setting cannot be read, since the key is in it', () => {
	write('settings/vault.json', '{"enabled":true,"key":');
	write('sessions/chat/session.json', 'words');
	const app = start();
	expect(app.getVault().enabled).toBe(true);
	for (const next of [true, false]) expect(() => app.setVault(next)).toThrow();
	app.sealRestored();
	app.enableVaultOnFreshInstall();
	expect(text('settings/vault.json')).toBe('{"enabled":true,"key":');
	expect(text('sessions/chat/session.json')).toBe('words');
});

it('seals what a restore brought back in plain text, only while it is on', () => {
	const app = start();
	write('sessions/chat/session.json', 'words');
	app.sealRestored();
	expect(text('sessions/chat/session.json')).toBe('words');
	expect(existsSync(at('settings/vault.json'))).toBe(false);
	app.setVault(true);
	write('sessions/chat/session.json', 'words');
	app.sealRestored();
	expect(text('sessions/chat/session.json')).not.toBe('words');
	expect(app.unseal(readFileSync(at('sessions/chat/session.json'))).toString()).toBe('words');
	expect(saved().pending).toBeUndefined();
});

it('goes on at the next start when a store could not be converted', () => {
	const app = start();
	const second = jest.fn();
	app.registerVaultHook(() => {
		throw new Error('The tasks are busy.');
	});
	app.registerVaultHook(second);
	expect(() => app.setVault(true)).toThrow('The tasks are busy.');
	expect(second).toHaveBeenCalledTimes(1);
	expect(saved().pending).toBe(true);
	const next = start();
	const hook = jest.fn();
	next.registerVaultHook(hook);
	next.enableVaultOnFreshInstall();
	expect(hook).toHaveBeenCalledTimes(1);
	expect(saved().pending).toBeUndefined();
	next.resumeVault();
	expect(hook).toHaveBeenCalledTimes(1);
});

it('is on for a new install, and for one that has chats with a notice until the user chose', () => {
	start().enableVaultOnFreshInstall();
	expect(saved()).toEqual({ enabled: true, key: expect.any(String) });

	rmSync(at('settings/vault.json'));
	write('sessions/chat/session.json', 'words');
	const app = start();
	app.enableVaultOnFreshInstall();
	expect(app.getVault()).toEqual({ enabled: true, available: true, notice: true });
	expect(start().getVault().notice).toBe(true);
	expect(text('sessions/chat/session.json')).not.toBe('words');
	app.setVault(false);
	expect(app.getVault().notice).toBe(false);

	const later = start();
	later.enableVaultOnFreshInstall();
	expect(later.getVault()).toEqual({ enabled: false, available: true, notice: false });
	expect(text('sessions/chat/session.json')).toBe('words');
});

it('stays off on a new install while the system has no keystore', () => {
	const app = start();
	app.safeStorage.isEncryptionAvailable.mockReturnValue(false);
	app.enableVaultOnFreshInstall();
	expect(app.getVault().enabled).toBe(false);
	expect(existsSync(at('settings/vault.json'))).toBe(false);
});

it('is locked while it is on and the system does not give the key', () => {
	const first = start();
	expect(first.isVaultLocked()).toBe(false);
	first.setVault(true);
	expect(first.isVaultLocked()).toBe(false);
	const later = start();
	later.safeStorage.isEncryptionAvailable.mockReturnValue(false);
	expect(later.isVaultLocked()).toBe(true);
	later.safeStorage.isEncryptionAvailable.mockReturnValue(true);
	expect(later.isVaultLocked()).toBe(false);
});
