import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import type Store from 'electron-store';
import { openStore } from '../shared/open_store';
import { userDataLocation } from '../shared/user_data_location';
import { isCodingProjectCreate, type CodingProject, type CodingProjectCreate, type CodingSettings } from '../../shared/coding_types';
import { agentLocation } from '../shared/agent_location';

interface StoredCodingProject extends Omit<CodingProject, 'available'> {
	readonly archived?: boolean;
}

export class CodingProjectStore {
	private readonly store: Store<{ projects: StoredCodingProject[] }>;
	private readonly workspaceDirectory: string;
	private readonly projectsDirectory: string;

	constructor(
		initialDirectories: readonly string[] = [],
		directory = path.join(userDataLocation(), 'coder')
	) {
		this.store = openStore<{ projects: StoredCodingProject[] }>({
			name: 'projects',
			cwd: directory,
			accessPropertiesByDotNotation: false,
			defaults: { projects: [] },
		});
		this.projectsDirectory = path.join(directory, 'workspaces');
		mkdirSync(this.projectsDirectory, { recursive: true });
		this.workspaceDirectory = path.resolve(agentLocation());
		for (const initialDirectory of initialDirectories) this.seed(initialDirectory);
	}

	private get projects(): StoredCodingProject[] {
		const projects = new Map(this.store.get('projects').map((project) => [project.id, project]));
		for (const entry of readdirSync(this.projectsDirectory, { withFileTypes: true })) {
			if (!entry.isDirectory()) continue;
			const file = path.join(this.projectsDirectory, entry.name, 'config.json');
			if (!existsSync(file)) continue;
			const project = JSON.parse(readFileSync(file, 'utf8')) as StoredCodingProject;
			if (project.id === entry.name) projects.set(project.id, project);
		}
		return [...projects.values()];
	}

	private save(project: StoredCodingProject): void {
		const directory = path.join(this.projectsDirectory, project.id);
		mkdirSync(path.join(directory, 'sessions'), { recursive: true });
		const file = path.join(directory, 'config.json');
		writeFileSync(file + '.tmp', JSON.stringify(project, null, 2), { mode: 0o600 });
		renameSync(file + '.tmp', file);
	}

	list(): CodingProject[] {
		return this.projects
			.filter((project) => !project.archived)
			.sort((left, right) => right.lastOpenedAt.localeCompare(left.lastOpenedAt))
			.map(({ archived: _archived, ...project }) => ({ ...project, available: this.isAvailable(project.directory) }));
	}

	get(projectId: string): CodingProject | undefined {
		return this.list().find((project) => project.id === projectId);
	}

	create(input?: CodingProjectCreate): CodingProject {
		if (input !== undefined && !isCodingProjectCreate(input))
			throw new Error('Invalid Coder workspace configuration.');
		const settings = input?.settings ? this.normalizeSettings(input.settings) : undefined;
		const id = randomUUID();
		const directory = path.join(this.projectsDirectory, id, 'files');
		mkdirSync(directory, { recursive: true });
		const names = new Set(this.projects.map((project) => project.name));
		let number = 1;
		while (names.has(`Workspace ${number}`)) number++;
		const timestamp = new Date().toISOString();
		const project: StoredCodingProject = {
			id,
			name: input?.name.trim() ?? `Workspace ${number}`,
			directory: realpathSync.native(directory),
			kind: 'agent-workspace',
			...(settings ? { settings } : {}),
			createdAt: timestamp,
			lastOpenedAt: timestamp,
		};
		this.save(project);
		return { ...project, available: true };
	}

	update(projectId: string, input: CodingProjectCreate): CodingProject {
		if (!isCodingProjectCreate(input))
			throw new Error('Invalid Coder workspace configuration.');
		const project = this.projects.find((item) => item.id === projectId && !item.archived);
		if (!project) throw new Error('Coder workspace is unavailable.');
		const settings = input.settings ? this.normalizeSettings(input.settings) : undefined;
		const next = { ...project, name: input.name.trim(), settings };
		this.save(next);
		return { ...next, available: this.isAvailable(next.directory) };
	}

	private normalizeSettings(settings: CodingSettings): CodingSettings {
		const directory = settings.workingDirectory?.trim();
		return {
			runtime: settings.runtime,
			providerId: settings.providerId,
			modelId: settings.modelId.trim(),
			thinkingLevel: settings.thinkingLevel,
			toolMode: settings.toolMode,
			...(directory ? { workingDirectory: this.canonicalDirectory(directory) } : {}),
		};
	}

	add(directory: string): CodingProject {
		const canonicalDirectory = this.canonicalDirectory(directory);
		const existing = this.projects.find(
			(project) => project.directory === canonicalDirectory
		);
		if (existing) {
			this.save({ ...existing, archived: false, lastOpenedAt: new Date().toISOString() });
			return this.get(existing.id) as CodingProject;
		}
		const timestamp = new Date().toISOString();
		const project: StoredCodingProject = {
			id: randomUUID(),
			name: path.basename(canonicalDirectory) || canonicalDirectory,
			directory: canonicalDirectory,
			kind: this.projectKind(canonicalDirectory),
			createdAt: timestamp,
			lastOpenedAt: timestamp,
		};
		this.save(project);
		return { ...project, available: true };
	}

	remove(projectId: string): boolean {
		const project = this.projects.find((project) => project.id === projectId && !project.archived);
		if (!project) return false;
		this.save({ ...project, archived: true });
		return true;
	}

	touch(projectId: string): void {
		const timestamp = new Date().toISOString();
		const project = this.projects.find((project) => project.id === projectId);
		if (project) this.save({ ...project, lastOpenedAt: timestamp });
	}

	private seed(directory: string): void {
		try {
			const canonicalDirectory = this.canonicalDirectory(directory);
			if (this.projects.some((project) => project.directory === canonicalDirectory)) {
				return;
			}
			this.add(canonicalDirectory);
		} catch {
			return;
		}
	}

	private canonicalDirectory(directory: string): string {
		if (!path.isAbsolute(directory)) throw new Error('Coding project directory must be absolute.');
		const absoluteDirectory = path.resolve(directory);
		if (!existsSync(absoluteDirectory) || !statSync(absoluteDirectory).isDirectory()) {
			throw new Error('Coding project directory is unavailable.');
		}
		return realpathSync.native(absoluteDirectory);
	}

	private projectKind(directory: string): CodingProject['kind'] {
		const relative = path.relative(this.workspaceDirectory, directory);
		return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..')
			? 'agent-workspace'
			: 'external';
	}

	private isAvailable(directory: string): boolean {
		try {
			return existsSync(directory) && statSync(directory).isDirectory();
		} catch {
			return false;
		}
	}
}
