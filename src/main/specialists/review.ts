import { lstatSync, rmSync } from 'node:fs';
import path from 'node:path';
import type { SpecialistReview } from '../../shared/specialists';
import { createSkillRegistrySnapshot } from '../agent/skills';
import { modelInstalled } from './installed';
import { references } from './references';
import { resolveSpecialist } from './resolve';
import { specialistsRoot } from './root';
import { stageSpecialist } from './stage';

export function reviewSpecialist(folder: string): SpecialistReview {
	const { specialist, root } = stageSpecialist(folder);
	rmSync(root, { recursive: true, force: true });
	return {
		specialist,
		exists: lstatSync(path.join(specialistsRoot(), specialist.manifest.name), { throwIfNoEntry: false }) !== undefined,
		missing: resolveSpecialist(specialist.manifest, createSkillRegistrySnapshot('kucedr').skills, modelInstalled, references),
	};
}
