import type { PluginSource } from './plugin_types';

export type SkillSource = 'user' | 'plugin' | SkillExternalSourceId;

/** Other harnesses' skill folders, read in place when the user switches them on. */
export const SKILL_EXTERNAL_SOURCES = [
	{ id: 'claude', name: 'Claude Code', folder: '.claude/skills' },
	{ id: 'codex', name: 'Codex', folder: '.codex/skills' },
	{ id: 'pi', name: 'Pi', folder: '.pi/agent/skills' },
	{ id: 'cline', name: 'Cline', folder: '.cline/skills' },
] as const;

export type SkillExternalSourceId = (typeof SKILL_EXTERNAL_SOURCES)[number]['id'];

export interface SkillSourceInfo {
	id: SkillExternalSourceId;
	name: string;
	directory: string;
	enabled: boolean;
	/** Folders with a SKILL.md in the directory; 0 when the directory is missing. */
	count: number;
}

/** Where a skill can load: Kucedr's own agent and the coding harnesses. */
export const SKILL_HARNESSES = ['kucedr', 'claude', 'codex', 'cline', 'pi', 'droid', 'opencode'] as const;
export const OWN_SKILL_HARNESS = SKILL_HARNESSES[0];

export interface SkillManifest {
	name: string;
	description: string;
	version?: string;
	/** Harness ids from SKILL_HARNESSES, or `all`; a skill without the field loads everywhere. */
	harnesses?: string[];
	license?: string;
	compatibility?: string;
	allowedTools?: string[];
	metadata?: Record<string, string>;
}

export interface SkillInfo {
	id: string;
	name: string;
	description: string;
	folderPath: string;
	skillPath?: string;
	manifest: SkillManifest;
	source: SkillSource;
	/** Set when an installed plugin contributes this skill. */
	plugin?: PluginSource;
	hash: string;
	diagnostics?: SkillDiagnostic[];
	structure?: SkillStructureInfo;
}

export interface SkillDownloadResult {
	id: string;
	destinationPath: string;
	name?: string;
}

export interface SkillLoadResult {
	id: string;
	name: string;
	canonicalRoot: string;
	instructions: string;
	source: SkillSource;
	hash: string;
	version?: string;
	resources: string[];
	warnings: SkillDiagnostic[];
}

export interface SkillRegistrySnapshot {
	skills: readonly SkillInfo[];
	/** Folders under a skill root that failed validation, with their diagnostics. */
	invalid: readonly SkillInfo[];
	diagnostics: readonly SkillDiagnostic[];
}

export interface SkillValidationIssue {
	code: string;
	message: string;
}

export interface SkillValidationResult {
	valid: boolean;
	issues: SkillValidationIssue[];
	warnings?: SkillValidationIssue[];
}

export interface SkillDeleteResult {
	id: string;
	name: string;
	deleted: boolean;
}

export interface SkillDiagnostic {
	level: 'warning' | 'error';
	code: string;
	message: string;
}

export interface SkillStructureInfo {
	format: 'agent-skill';
	standard: 'agentskills.io';
	resourceDirectories: string[];
}

export interface SkillImportSkipped {
	name: string;
	sourcePath: string;
	reason: string;
}

export interface SkillImportResult {
	imported: SkillInfo[];
	skipped: SkillImportSkipped[];
}
