import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-secret-stores-')));
const home = path.join(root, 'home');
jest.spyOn(os, 'homedir').mockReturnValue(home);
process.env.KUCEDR_E2E_DATA_ROOT = path.join(root, 'data');

import { isProtectedTarget } from '../../../../src/main/agent/permissions/protected_target';
import { secretStores } from '../../../../src/main/shared/secret_stores';

const whatsapp = path.join(home, '.kucedr-whatsapp');
const own = (): string[] => secretStores().filter((store) => store.startsWith(whatsapp));

afterAll(() => {
	jest.restoreAllMocks();
	fs.rmSync(root, { recursive: true, force: true });
});

it('keeps all that the WhatsApp plugin stores but the files it downloads from every agent', () => {
	expect(own()).toEqual([]);

	const media = path.join(whatsapp, 'media', 'photo.jpg');
	const kept = ['auth.db', 'auth.db-wal', 'messages.db', 'added-later/notes.txt'].map((name) => path.join(whatsapp, name));
	for (const file of [media, ...kept]) {
		fs.mkdirSync(path.dirname(file), { recursive: true });
		fs.writeFileSync(file, 'x');
	}

	expect(own().sort()).toEqual(['added-later', 'auth.db', 'auth.db-wal', 'messages.db'].map((name) => path.join(whatsapp, name)));
	for (const file of kept) expect([file, isProtectedTarget(file, 'read'), isProtectedTarget(file, 'write')]).toEqual([file, true, true]);
	expect(isProtectedTarget(media, 'read')).toBe(false);
});

it('keeps the whole folder from every agent when it cannot be listed', () => {
	fs.rmSync(whatsapp, { recursive: true, force: true });
	fs.writeFileSync(whatsapp, 'x');
	expect(own()).toEqual([whatsapp]);
});
