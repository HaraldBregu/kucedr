import fs from 'node:fs';
import path from 'node:path';
import type { SkillValidationIssue } from '../../../shared/skills_types';
import { frontMatter } from './skills_front_matter';
import { SKILL_FILE } from './skills_limits';
import { validateSkill } from './skills_validate';
import { phrase } from '../../phrase';

const RESOURCE_DIRECTORIES = ['scripts', 'references', 'assets'];
const VERSION = /^\d+\.\d+\.\d+$/;
const LINK = /\]\(([^)\s#]+)(?:#[^)\s]*)?\)/g;

export function lintSkill(folder: string): SkillValidationIssue[] {
	const { valid, issues } = validateSkill(folder);
	if (!valid) return issues;
	const found: SkillValidationIssue[] = [];
	const { version } = frontMatter(fs.readFileSync(path.join(folder, SKILL_FILE), 'utf8'));
	if (typeof version !== 'string' || !VERSION.test(version))
		found.push({ code: 'missing-version', message: phrase('skillVersion') });
	for (const entry of fs.readdirSync(folder, { withFileTypes: true }))
		if (entry.isDirectory() && !RESOURCE_DIRECTORIES.includes(entry.name))
			found.push({
				code: 'unexpected-folder',
				message: phrase('skillFolderUnknown', { name: entry.name, RESOURCE_DIRECTORIES: RESOURCE_DIRECTORIES.join(', ') }),
			});
	for (const file of fs.readdirSync(folder, { recursive: true, encoding: 'utf8' })) {
		if (!file.endsWith('.md')) continue;
		const document = path.join(folder, file);
		for (const [, target] of fs.readFileSync(document, 'utf8').matchAll(LINK)) {
			if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue;
			if (!fs.existsSync(path.resolve(path.dirname(document), decodeURI(target))))
				found.push({ code: 'missing-file', message: phrase('skillLinkMissing', { file, target }) });
		}
	}
	return found;
}
