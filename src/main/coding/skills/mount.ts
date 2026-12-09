import { mkdir, readdir, readlink, rm, symlink } from 'node:fs/promises';
import path from 'node:path';
import type { HostSkill } from '../host/protocol';

// Where each harness looks for skill folders, under the home Kucedr gives it. Claude reads them as
// the skills of a plugin named after the folder above; Droid's home is the user's own.
const FOLDERS: Readonly<Record<string, string>> = {
	claude: 'kucedr/skills',
	codex: 'codex/skills',
	cline: 'cline/skills',
	pi: 'agent/skills',
	droid: '.factory/skills',
	opencode: 'opencode/skills',
};

// Links every offered skill into the harness's skills folder, so each harness loads the one copy of a
// skill through its own convention. Links to skills no longer offered go; the harness's own folders stay.
export async function mountSkills(harness: string, home: string, skills: readonly HostSkill[]): Promise<string> {
	const directory = path.join(home, FOLDERS[harness]);
	await mkdir(directory, { recursive: true });
	const wanted = new Map(skills.map((skill) => [skill.name, skill.folder]));
	for (const entry of await readdir(directory, { withFileTypes: true })) {
		if (!entry.isSymbolicLink()) continue;
		const link = path.join(directory, entry.name);
		if ((await readlink(link)) === wanted.get(entry.name)) wanted.delete(entry.name);
		else await rm(link, { force: true });
	}
	// Another session of the same harness may be linking the same skills at this moment.
	for (const [name, folder] of wanted)
		await symlink(folder, path.join(directory, name), 'junction').catch((error: NodeJS.ErrnoException) => {
			if (error.code !== 'EEXIST') throw error;
		});
	return directory;
}
