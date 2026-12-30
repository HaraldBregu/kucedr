import { existsSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { safeStorage } from 'electron';
import { CoderCredentials } from '../../../../src/main/coding/credentials';

it('keeps keys scoped to their harness and removes only the selected credential', () => {
	const directory = path.join(mkdtempSync(path.join(tmpdir(), 'coder-credentials-')), 'coder');
	const credentials = new CoderCredentials(directory);
	credentials.set('pi:openai', 'pi-key');
	credentials.set('codex:openai', 'codex-key');
	credentials.set('pi:anthropic', 'pi-anthropic-key');
	credentials.set('cline:cline', 'cline-key');
	expect(credentials.get('pi:openai')).toBe('pi-key');
	expect(credentials.get('codex:openai')).toBe('codex-key');
	credentials.set('codex:openai', '');
	expect(credentials.get('codex:openai')).toBeUndefined();
	expect(credentials.get('pi:openai')).toBe('pi-key');
	expect(credentials.get('pi:anthropic')).toBe('pi-anthropic-key');
	expect(credentials.get('cline:cline')).toBe('cline-key');
	expect(safeStorage.encryptString).toHaveBeenCalledWith('pi-anthropic-key');
	expect(
		Object.keys(JSON.parse(readFileSync(path.join(directory, 'credentials.json'), 'utf8')))
	).toEqual(['pi:openai', 'pi:anthropic', 'cline:cline']);
});

describe('a computer that cannot keep a key safe', () => {
	const platform = Object.getOwnPropertyDescriptor(process, 'platform')!;
	const opened = () => {
		const directory = path.join(mkdtempSync(path.join(tmpdir(), 'coder-credentials-')), 'coder');
		return { credentials: new CoderCredentials(directory), file: path.join(directory, 'credentials.json') };
	};

	afterEach(() => {
		Object.defineProperty(process, 'platform', platform);
		jest.mocked(safeStorage.isEncryptionAvailable).mockReturnValue(true);
		jest.mocked(safeStorage.getSelectedStorageBackend).mockReturnValue('gnome_libsecret');
	});

	it('gets none written, on Linux without a keyring too', () => {
		const { credentials, file } = opened();
		jest.mocked(safeStorage.isEncryptionAvailable).mockReturnValue(false);
		expect(() => credentials.set('claude:agent', 'sk-1')).toThrow();
		jest.mocked(safeStorage.isEncryptionAvailable).mockReturnValue(true);
		jest.mocked(safeStorage.getSelectedStorageBackend).mockReturnValue('basic_text');
		Object.defineProperty(process, 'platform', { value: 'linux' });
		expect(() => credentials.set('claude:agent', 'sk-1')).toThrow();
		expect(existsSync(file)).toBe(false);
	});

	it('says so for a saved key and nothing for one that is not', () => {
		const { credentials, file } = opened();
		credentials.set('claude:agent', ' sk-1 \n');
		expect(credentials.get('claude:agent')).toBe('sk-1');
		expect(statSync(file).mode & 0o777).toBe(0o600);
		jest.mocked(safeStorage.isEncryptionAvailable).mockReturnValue(false);
		expect(() => credentials.get('claude:agent')).toThrow();
		expect(credentials.get('codex:agent')).toBeUndefined();
	});
});
