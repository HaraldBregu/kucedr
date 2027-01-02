import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import type {
	SkillDiagnostic,
	SkillLoadResult,
	SkillRegistrySnapshot,
} from '../../../shared/skills_types';
import {
	SKILL_FILE,
	SKILL_MAX_BYTES,
	SKILL_RECOMMENDED_LINES,
	SKILL_RECOMMENDED_TOKENS,
} from './skills_limits';
import { listSkillResources } from './skills_resources';
import { stripFrontmatter } from './skills_strip_frontmatter';
import { validateSkill } from './skills_validate';
import { phrase } from '../../phrase';

export async function inspectSkill(
	snapshot: SkillRegistrySnapshot,
	name: string
): Promise<SkillLoadResult> {
	const wanted = name.trim().toLowerCase();
	const skill = snapshot.skills.find(
		(entry) => entry.name.toLowerCase() === wanted || entry.id.toLowerCase() === wanted
	);
	if (!skill) throw new Error(`Skill "${name}" was not found in this run's registry.`);
	const validation = validateSkill(skill.folderPath);
	if (!validation.valid)
		throw new Error(
			phrase('skillMalformed', { name: skill.name, value: validation.issues.map((issue) => issue.message).join('; ') })
		);
	const canonicalRoot = fs.realpathSync(skill.folderPath);
	const skillPath = fs.realpathSync(path.join(canonicalRoot, SKILL_FILE));
	const source = fs.readFileSync(skillPath, 'utf8');
	if (Buffer.byteLength(source, 'utf8') > SKILL_MAX_BYTES)
		throw new Error(phrase('skillFileTooLarge', { name: skill.name, SKILL_MAX_BYTES }));
	const hash = createHash('sha256').update(source).digest('hex');
	const instructions = stripFrontmatter(source);
	const lineCount = instructions.split(/\r?\n/).length;
	const estimatedTokens = Math.ceil(Buffer.byteLength(instructions, 'utf8') / 3);
	const warnings: SkillDiagnostic[] = [];
	if (lineCount > SKILL_RECOMMENDED_LINES || estimatedTokens > SKILL_RECOMMENDED_TOKENS) {
		warnings.push({
			level: 'warning',
			code: 'large-instructions',
			message: phrase('skillLong', { estimatedTokens, lineCount }),
		});
	}
	const { resources, skipped } = listSkillResources(canonicalRoot);
	if (skipped.length > 0) {
		warnings.push({
			level: 'warning',
			code: 'skipped-resources',
			message: phrase('skillLinksSkipped', { skipped: skipped.join(', ') }),
		});
	}
	return {
		id: skill.id,
		name: skill.name,
		canonicalRoot,
		instructions,
		source: skill.source,
		hash,
		...(skill.manifest.version ? { version: skill.manifest.version } : {}),
		resources,
		warnings,
	};
}
