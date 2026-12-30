import os from 'node:os';
import path from 'node:path';
import { normalizePermissionsSchema } from '../../../../../src/main/agent/permissions/normalize_permissions_schema';

const native = (root: string): string => path.resolve(os.homedir(), root);

describe('normalizePermissionsSchema', () => {
	it('converts legacy strings to literal rules and deduplicates every bucket', () => {
		expect(
			normalizePermissionsSchema({
				read: { allow: ['/repo/**', '/repo/**', { root: '/repo', recursive: true }, 42], deny: [] },
				write: { allow: ['/repo/file.txt'], deny: ['/private/**'] },
				exec: { allow: ['/repo/*/build/**'], deny: ['/secret/*.pem'] },
			})
		).toEqual({
			permissions: {
				read: { allow: [{ root: native('/repo'), recursive: true }], deny: [] },
				write: {
					allow: [{ root: native('/repo/file.txt'), recursive: false }],
					deny: [{ root: native('/private'), recursive: true }],
				},
				exec: { allow: [], deny: [{ root: native('/secret'), recursive: true }] },
			},
			dropped: ['/repo/*/build/**', `/secret/*.pem → ${native('/secret')}`],
		});
	});

	it('takes a folder by its whole name, spaces at its ends included, and skips a blank one', () => {
		const given = [{ root: '/shop/Old ', recursive: true }, { root: '/shop/ notes', recursive: false }, { root: ' ', recursive: true }, '  '];
		expect(normalizePermissionsSchema({ read: { deny: given } })).toMatchObject({
			permissions: {
				read: { deny: [{ root: native('/shop/Old '), recursive: true }, { root: native('/shop/ notes'), recursive: false }] },
			},
			dropped: [],
		});
	});

	it('returns empty rules for invalid and legacy schemas', () => {
		expect(normalizePermissionsSchema({ tools: {}, directories: [] }).permissions).toEqual({
			read: { allow: [], deny: [] },
			write: { allow: [], deny: [] },
			exec: { allow: [], deny: [] },
		});
	});
});
