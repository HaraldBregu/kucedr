import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import type Store from 'electron-store';
import { openStore } from '../shared/open_store';
import { userDataLocation } from '../shared/user_data_location';
import type { CodingProject } from '../../shared/coding_types';
import { agentLocation } from '../shared/agent_location';
import { phrase } from '../phrase';

interface StoredCodingProject extends Omit<CodingProject, 'available'> {
	readonly archived?: boolean;
}

export class CodingProjectStore {
	private readonly store: Store<{ projects: StoredCodingProject[] }>;
	private readonly workspaceDirectory: string;
	private readonly projectsDirectory: string;
	private held?: Map<string, StoredCodingProject>;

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

	// Read from disk once, since only this store writes them.
	private get projects(): StoredCodingProject[] {
		if (this.held) return [...this.held.values()];
		const projects = new Map(this.store.get('projects').map((project) => [project.id, project]));
		for (const entry of readdirSync(this.projectsDirectory, { withFileTypes: true })) {
			if (!entry.isDirectory()) continue;
			const file = path.join(this.projectsDirectory, entry.name, 'config.json');
			if (!existsSync(file)) continue;
			const project = JSON.parse(readFileSync(file, 'utf8')) as StoredCodingProject;
			if (project.id === entry.name) projects.set(project.id, project);
		}
		this.held = projects;
		return [...projects.values()];
	}

	private save(project: StoredCodingProject): void {
		const directory = path.join(this.projectsDirectory, project.id);
		mkdirSync(path.join(directory, 'sessions'), { recursive: true });
		const file = path.join(directory, 'config.json');
		writeFileSync(file + '.tmp', JSON.stringify(project, null, 2), { mode: 0o600 });
		renameSync(file + '.tmp', file);
		this.held?.set(project.id, project);
	}

	// A run on a copy of the files has a project of its own, which goes once the copy is gone and no session is left in it.
	private prune(): void {
		for (const { id, directory } of this.projects) {
			const sessions = path.join(this.projectsDirectory, id, 'sessions');
			try {
				if (this.isAvailable(directory) || !existsSync(sessions) || readdirSync(sessions).length) continue;
				rmSync(path.dirname(sessions), { recursive: true, force: true });
				this.held?.delete(id);
			} catch (error) {
				console.warn('[coding]', 'An old project could not be deleted.', error);
			}
		}
	}

	list(): CodingProject[] {
		return this.projects
			.filter((project) => !project.archived)
			.sort((left, right) => right.lastOpenedAt.localeCompare(left.lastOpenedAt))
			.map(({ archived: _archived, ...project }) => ({ ...project, available: this.isAvailable(project.directory) }));
	}

	get(projectId: string): CodingProject | undefined {
		const found = this.projects.find((project) => project.id === projectId);
		if (!found || found.archived) return undefined;
		const { archived: _archived, ...project } = found;
		return { ...project, available: this.isAvailable(project.directory) };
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
		this.prune();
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
			throw new Error(phrase('codingFolderMissing'));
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
