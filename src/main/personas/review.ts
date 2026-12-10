import { lstatSync, rmSync } from 'node:fs';
import path from 'node:path';
import type { PersonaReview } from '../../shared/personas';
import { createSkillRegistrySnapshot } from '../agent/skills';
import { modelInstalled } from './installed';
import { references } from './references';
import { resolvePersona } from './resolve';
import { personasRoot } from './root';
import { stagePersona } from './stage';

export function reviewPersona(folder: string): PersonaReview {
	const { persona, root } = stagePersona(folder);
	rmSync(root, { recursive: true, force: true });
	return {
		persona,
		exists: lstatSync(path.join(personasRoot(), persona.manifest.name), { throwIfNoEntry: false }) !== undefined,
		missing: resolvePersona(persona.manifest, createSkillRegistrySnapshot('kucedr').skills, modelInstalled, references),
	};
}
