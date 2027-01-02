import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-refusals-')));
const home = path.join(root, 'home');
const data = path.join(root, 'data');
jest.spyOn(os, 'homedir').mockReturnValue(home);
process.env.KUCEDR_E2E_DATA_ROOT = data;

const mockLookup = jest.fn();
jest.mock('node:dns/promises', () => ({ lookup: (...args: unknown[]) => mockLookup(...args) }));
jest.mock('@anthropic-ai/sandbox-runtime', () => ({
	SandboxManager: { annotateStderrWithSandboxFailures: (_id: string, stderr: string) => stderr },
	VENDORED_SRT_WIN_EXE: '/vendor/srt-win.exe',
	getDefaultWritePaths: () => [],
}));

import { getPermissions, setPermissions } from '../../../../src/main/agent/agent_store';
import { approvedGrants } from '../../../../src/main/agent/permissions/approved';
import { ExecSandbox } from '../../../../src/main/agent/sandbox';
import { egress } from '../../../../src/main/agent/sandbox/egress';
import { readPolicy } from '../../../../src/main/agent/sandbox/policy';
import { getSites, opened, refused, setSites } from '../../../../src/main/agent/sandbox/sites';

const platform = Object.getOwnPropertyDescriptor(process, 'platform')!;
const on = (value: string): void => void Object.defineProperty(process, 'platform', { ...platform, value });
const write = (...names: string[]): string => {
	const file = path.join(...names);
	fs.mkdirSync(path.dirname(file), { recursive: true });
	fs.writeFileSync(file, 'x');
	return file;
};
const said = (stderr: string): string => new ExecSandbox().annotate('command', stderr, true);

beforeEach(() => {
	for (const folder of [home, path.join(data, 'workspace'), path.join(data, 'library')]) fs.mkdirSync(folder, { recursive: true });
	mockLookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
});
afterEach(() => {
	Object.defineProperty(process, 'platform', platform);
	setSites({ strict: false, hosts: [] });
	opened.clear();
	refused.clear();
});
afterAll(() => {
	jest.restoreAllMocks();
	fs.rmSync(root, { recursive: true, force: true });
});

describe('what the agent is told about a refused command', () => {
	it('is that nothing opens a place closed to it', () => {
		const answer = said(`cat: ${write(home, '.ssh', 'known_hosts')}: Operation not permitted`);
		expect(answer).toContain('no approval opens it');
		expect(answer).not.toContain('readRoots');
		expect(answer).not.toContain('additionalRoots');
	});

	it('is to ask for the folder of a file outside, by name', () => {
		const file = write(home, 'projects', 'app', 'plan.md');
		const answer = said(`cat: ${file}: Operation not permitted`);
		expect(answer).toContain(`readRoots: ["${path.dirname(file)}"]`);
		expect(answer).toContain('approval card');
	});

	it('is to ask for one file only where its folder would be the whole home', () => {
		const file = write(home, 'notes.txt');
		expect(said(`cat: ${file}: Permission denied`)).toContain(`readRoots: ["${file}"]`);
	});

	it('is that a saved sign-in needs the user each time', () => {
		const answer = said(`cat: ${write(home, '.npmrc')}: Operation not permitted`);
		expect(answer).toContain('Saved sign-ins');
		expect(answer).toContain('elevated: true');
		expect(answer).not.toContain('readRoots');
	});

	it('is that the user blocked the place', () => {
		const before = getPermissions();
		const reading = write(home, 'diary', 'may.md');
		const writing = write(home, 'photos', 'a.png');
		setPermissions({
			...before,
			read: { ...before.read, deny: [{ root: path.dirname(reading), recursive: true }] },
			write: { ...before.write, deny: [{ root: path.dirname(writing), recursive: true }] },
		});
		try {
			expect(said(`cat: ${reading}: Operation not permitted`)).toContain("The user's permission settings block commands there");
			expect(said(`touch: ${writing}: Operation not permitted`)).toContain("The user's permission settings block writing there.");
		} finally {
			setPermissions(before);
		}
	});

	it('is to write elsewhere when the place is only readable', () => {
		expect(said(`touch: ${path.join(data, 'mcp', 'servers', 'mine.js')}: Operation not permitted`)).toContain('No approval lets a sandboxed command or the file tools write there');
	});

	it('is how to change the settings of a program in the workspace on a Mac', () => {
		on('darwin');
		const answer = said(`touch: ${path.join(data, 'workspace', '.git', 'hooks', 'pre-commit')}: Operation not permitted`);
		expect(answer).toContain('lies in a settings folder or file');
		expect(answer).toContain('change it with write or edit');
	});

	it('names the end of a move that was refused, not the free one', () => {
		const free = write(data, 'workspace', 'a.txt');
		const outside = path.join(home, 'projects', 'app', 'a.txt');
		expect(said(`mv: rename ${outside} to ${free}: Operation not permitted`)).toContain(`["${path.dirname(outside)}"]`);
	});

	it('is that a file it cannot see is there', () => {
		const file = write(home, 'projects', 'hidden.md');
		expect(said(`cat: ${file}: No such file or directory`)).toContain('That path exists, but the sandbox hides it.');
		expect(said(`cat: ${path.join(home, 'gone.md')}: No such file or directory`)).not.toContain('sandbox');
	});

	it('is to open the settings when the sandbox itself does not start', () => {
		expect(said('bwrap: setting up uid map: Permission denied')).toContain('Settings > Permissions');
		expect(new ExecSandbox().annotate('command', 'bwrap: setting up uid map: Permission denied', false)).not.toContain('Settings > Permissions');
	});

	it('is nothing for an ordinary failure', () => {
		expect(said('error: expected ; before }')).toBe('error: expected ; before }');
	});
});

describe('the sites a command may reach', () => {
	const reach = (host: string) => egress({ host } as never);

	it('are every public one, never this computer or its network', async () => {
		await expect(reach('example.com')).resolves.toBe(true);
		for (const host of ['localhost', '127.0.0.1', '[::1]', '10.0.0.4', '192.168.1.1', '169.254.169.254', '0x7f000001'])
			expect([host, await reach(host)]).toEqual([host, false]);
		mockLookup.mockResolvedValue([{ address: '93.184.216.34' }, { address: '192.168.1.1' }]);
		await expect(reach('rebind.example')).resolves.toBe(false);
		mockLookup.mockRejectedValue(new Error('no such host'));
		await expect(reach('gone.example')).resolves.toBe(false);
	});

	it('are only the listed ones and those below them once the list is strict', async () => {
		setSites({ strict: true, hosts: ['GitHub.com.', 'github.com'] });
		expect(getSites()).toEqual({ strict: true, hosts: ['github.com'] });
		await expect(reach('api.github.com')).resolves.toBe(true);
		await expect(reach('evilgithub.com')).resolves.toBe(false);
		await expect(reach('github.com.evil.com')).resolves.toBe(false);
		opened.set('command', ['npmjs.org']);
		await expect(reach('registry.npmjs.org')).resolves.toBe(true);
	});

	it('are named to the agent once when refused', async () => {
		setSites({ strict: true, hosts: [] });
		await reach('pypi.org');
		const answer = said('curl: (56) CONNECT tunnel failed, response 403');
		expect(answer).toContain('Network access to pypi.org was refused');
		expect(answer).toContain('allowHosts');
		expect(said('curl: (56) failed')).toBe('curl: (56) failed');
	});

	it.each([
		['a bare ending', { strict: true, hosts: ['com'] }],
		['an address with a path', { strict: true, hosts: ['github.com/kucedr'] }],
		['a wildcard', { strict: true, hosts: ['*'] }],
		['no switch', { hosts: [] }],
	])('are not changed by %s', (_name, next) => {
		setSites({ strict: true, hosts: ['github.com'] });
		expect(() => setSites(next as never)).toThrow();
		expect(getSites()).toEqual({ strict: true, hosts: ['github.com'] });
	});
});

describe('the folders a command may read', () => {
	const shop = path.join(home, 'shop');
	const secret = path.join(shop, 'secret');

	beforeEach(() => {
		write(secret, 'a.txt');
		write(shop, 'docs', 'b.txt');
	});

	it('leave out the rest of the home, and a folder closed inside an open one', () => {
		on('darwin');
		const { denyRead, allowRead } = readPolicy([secret], [shop, path.join(secret, 'deep')], []);
		expect(denyRead).toEqual(expect.arrayContaining([home, secret]));
		expect(allowRead).toEqual([shop]);
	});

	it('are not all of the disk where a rule opens it, and what is closed stays closed', () => {
		on('darwin');
		expect(readPolicy([secret], [path.parse(root).root], [])).toEqual({ denyRead: [secret], allowRead: [] });
	});

	it('leave a tool folder that is a link to a closed one out', () => {
		on('darwin');
		fs.symlinkSync(secret, path.join(home, '.cache'));
		expect(readPolicy([secret], [], [path.join(home, '.cache'), path.join(home, '.npm')]).allowRead).toEqual([path.join(home, '.npm')]);
	});

	it('are given one by one around the one it may write to on Linux', () => {
		on('linux');
		const { allowRead } = readPolicy([secret], [shop], [], [path.join(shop, 'docs')]);
		expect(allowRead).toEqual([]);
		write(shop, 'more', 'c.txt');
		expect(readPolicy([secret], [shop], [], [path.join(shop, 'docs')]).allowRead).toEqual([path.join(shop, 'more')]);
	});
});

it('counts a folder approved for this call as one the command may write to', () => {
	on('darwin');
	const folder = path.join(home, 'projects', 'repo');
	fs.mkdirSync(folder, { recursive: true });
	const failure = `touch: ${path.join(folder, '.claude', 'commands', 'new.md')}: Operation not permitted`;
	expect(said(failure)).toContain('approval card');
	const answer = approvedGrants.run([{ kind: 'exec', root: folder }], () => said(failure));
	expect(answer).toContain('lies in a settings folder or file');
	expect(answer).not.toContain('approval card');
});
