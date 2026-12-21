import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { ToolExecutors } from '@cline/sdk';
import { SKILL_FILE } from '../../agent/skills/skills_limits';
import { stripFrontmatter } from '../../agent/skills/skills_strip_frontmatter';
import type { HostSkill } from '../host/protocol';

// Cline loads skills through its skills tool, not from a folder. The tool's description names each
// skill with what it is for, and a call returns the skill's instructions and the folder its files are in.
export function skillsExecutor(skills: readonly HostSkill[]): NonNullable<ToolExecutors['skills']> {
	const executor: NonNullable<ToolExecutors['skills']> = async (name, args) => {
		const wanted = name.trim().replace(/^\/+/, '').toLowerCase();
		const skill = skills.find((item) => item.name === wanted);
		if (!skill) return `Skill "${name}" not found. Available skills: ${skills.map((item) => item.name).join(', ')}`;
		const instructions = stripFrontmatter(await readFile(path.join(skill.folder, SKILL_FILE), 'utf8'));
		return [
			`<command-name>${skill.name}</command-name>`,
			...(args?.trim() ? [`<command-args>${args.trim()}</command-args>`] : []),
			`<skill-root>${skill.folder}</skill-root>`,
			`<command-instructions>\n${instructions}\n</command-instructions>`,
		].join('\n');
	};
	executor.configuredSkills = skills.map((skill) => ({
		id: skill.name,
		name: `\n- ${skill.name}: ${skill.description}`,
		description: skill.description,
		disabled: false,
	}));
	return executor;
}
