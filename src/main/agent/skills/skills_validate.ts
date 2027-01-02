import fs from 'node:fs';
import path from 'node:path';
import { frontMatter } from './skills_front_matter';
import { SKILL_HARNESSES } from '../../../shared/skills_types';
import type { SkillValidationIssue, SkillValidationResult } from '../../../shared/skills_types';
import { SKILL_FILE, SKILL_MAX_BYTES } from './skills_limits';
import { phrase } from '../../phrase';

const NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const STANDARD_FIELDS = new Set([
	'name',
	'description',
	'license',
	'compatibility',
	'metadata',
	'allowed-tools',
	'version',
	'harnesses',
]);
const HARNESSES: readonly string[] = ['all', ...SKILL_HARNESSES];

export function validateSkill(folder: string): SkillValidationResult {
	const issues: SkillValidationIssue[] = [];
	const skillPath = path.join(folder, SKILL_FILE);
	if (!fs.existsSync(skillPath)) {
		issues.push({ code: 'missing-skill-md', message: phrase('skillFileMissing', { SKILL_FILE, folder }) });
		return { valid: false, issues };
	}
	let canonicalFolder: string;
	let canonicalSkillPath: string;
	let skillSize: number;
	try {
		canonicalFolder = fs.realpathSync(folder);
		canonicalSkillPath = fs.realpathSync(skillPath);
		skillSize = fs.statSync(canonicalSkillPath).size;
	} catch {
		return {
			valid: false,
			issues: [{ code: 'unreadable-skill', message: phrase('skillFileUnresolved', { SKILL_FILE }) }],
		};
	}
	const relativePath = path.relative(canonicalFolder, canonicalSkillPath);
	if (
		relativePath.startsWith(`..${path.sep}`) ||
		relativePath === '..' ||
		path.isAbsolute(relativePath)
	) {
		return {
			valid: false,
			issues: [
				{
					code: 'skill-path-escape',
					message: phrase('skillFileOutside', { SKILL_FILE }),
				},
			],
		};
	}
	if (skillSize > SKILL_MAX_BYTES) {
		return {
			valid: false,
			issues: [
				{
					code: 'skill-too-large',
					message: phrase('skillFileLimit', { SKILL_FILE, SKILL_MAX_BYTES }),
				},
			],
		};
	}
	let data: Record<string, unknown>;
	try {
		const source = fs.readFileSync(canonicalSkillPath, 'utf8');
		if (Buffer.byteLength(source, 'utf8') > SKILL_MAX_BYTES) {
			return {
				valid: false,
				issues: [
					{
						code: 'skill-too-large',
						message: phrase('skillFileLimit', { SKILL_FILE, SKILL_MAX_BYTES }),
					},
				],
			};
		}
		data = frontMatter(source);
	} catch {
		return {
			valid: false,
			issues: [{ code: 'invalid-skill-md', message: phrase('skillFileUnparsed', { SKILL_FILE }) }],
		};
	}
	if (typeof data.name !== 'string' || data.name.trim() === '') {
		issues.push({ code: 'missing-name', message: phrase('skillNoName') });
	} else if (data.name.length > 64 || !NAME_PATTERN.test(data.name)) {
		issues.push({
			code: 'invalid-name',
			message:
				phrase('skillNameRule'),
		});
	}
	if (typeof data.name === 'string' && data.name !== path.basename(canonicalFolder)) {
		issues.push({
			code: 'name-folder-mismatch',
			message: phrase('skillNameFolder', { canonicalFolder: path.basename(canonicalFolder) }),
		});
	}
	if (typeof data.description !== 'string' || data.description.trim() === '') {
		issues.push({
			code: 'missing-description',
			message: phrase('skillNoDescription'),
		});
	} else if (data.description.length > 1024) {
		issues.push({
			code: 'invalid-description',
			message: phrase('skillDescriptionLimit'),
		});
	}
	if (data.license !== undefined && typeof data.license !== 'string') {
		issues.push({ code: 'invalid-license', message: phrase('skillLicense') });
	}
	if (
		data.compatibility !== undefined &&
		(typeof data.compatibility !== 'string' ||
			data.compatibility.length === 0 ||
			data.compatibility.length > 500)
	) {
		issues.push({
			code: 'invalid-compatibility',
			message: phrase('skillCompatibility'),
		});
	}
	if (
		data.metadata !== undefined &&
		(typeof data.metadata !== 'object' ||
			data.metadata === null ||
			Array.isArray(data.metadata) ||
			Object.values(data.metadata).some(
				(value) => !['string', 'number', 'boolean'].includes(typeof value)
			))
	) {
		issues.push({
			code: 'invalid-metadata',
			message: phrase('skillMetadata'),
		});
	}
	if (
		data['allowed-tools'] !== undefined &&
		(typeof data['allowed-tools'] !== 'string' || data['allowed-tools'].trim() === '')
	) {
		issues.push({
			code: 'invalid-allowed-tools',
			message: phrase('skillAllowedTools'),
		});
	}
	if (data.version !== undefined && !['string', 'number'].includes(typeof data.version)) {
		issues.push({ code: 'invalid-version', message: phrase('skillVersionType') });
	}
	if (
		data.harnesses !== undefined &&
		(!Array.isArray(data.harnesses) ||
			data.harnesses.length === 0 ||
			data.harnesses.some((harness) => !HARNESSES.includes(harness)))
	) {
		issues.push({
			code: 'invalid-harnesses',
			message: phrase('skillHarnesses', { HARNESSES: HARNESSES.join(', ') }),
		});
	}
	const warnings = Object.keys(data)
		.filter((key) => !STANDARD_FIELDS.has(key))
		.map((key) => ({
			code: 'unknown-field',
			message: phrase('skillFieldIgnored', { key }),
		}));
	return { valid: issues.length === 0, issues, ...(warnings.length > 0 ? { warnings } : {}) };
}
