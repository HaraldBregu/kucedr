import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { writeFileAtomic } from '../browser/write';
import { userDataLocation } from '../shared/user_data_location';

export interface ActiveSpecialist {
	readonly name: string;
	readonly hash: string;
}

/** The workspace key for the specialist a preset turns on everywhere a workspace has none of its own. */
export const ALL_WORKSPACES = '*';

const file = (): string => path.join(userDataLocation(), 'settings', 'specialists.json');

function read(): Record<string, ActiveSpecialist> {
	try {
		return (JSON.parse(readFileSync(file(), 'utf8')) ?? {}) as Record<string, ActiveSpecialist>;
	} catch {
		return {};
	}
}

export function getActiveSpecialist(workspaceId: string): ActiveSpecialist | undefined {
	const saved = read();
	const active = Object.hasOwn(saved, workspaceId) ? saved[workspaceId] : undefined;
	return typeof active?.name === 'string' && typeof active.hash === 'string'
		? { name: active.name, hash: active.hash }
		: undefined;
}

export function setActiveSpecialist(workspaceId: string, active?: ActiveSpecialist): void {
	const saved = read();
	if (active) saved[workspaceId] = active;
	else delete saved[workspaceId];
	mkdirSync(path.dirname(file()), { recursive: true, mode: 0o700 });
	writeFileAtomic(file(), JSON.stringify(saved));
}
