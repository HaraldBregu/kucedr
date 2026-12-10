import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { writeFileAtomic } from '../browser/write';
import { userDataLocation } from '../shared/user_data_location';

export interface ActivePersona {
	readonly name: string;
	readonly hash: string;
	/** The user picked a chat model while it was on, so its preferred model no longer applies. */
	readonly picked?: boolean;
}

const file = (): string => path.join(userDataLocation(), 'settings', 'personas.json');

function read(): Record<string, ActivePersona> {
	try {
		return (JSON.parse(readFileSync(file(), 'utf8')) ?? {}) as Record<string, ActivePersona>;
	} catch {
		return {};
	}
}

export function getActivePersona(workspaceId: string): ActivePersona | undefined {
	const saved = read();
	const active = Object.hasOwn(saved, workspaceId) ? saved[workspaceId] : undefined;
	return typeof active?.name === 'string' && typeof active.hash === 'string'
		? { name: active.name, hash: active.hash, ...(active.picked === true ? { picked: true } : {}) }
		: undefined;
}

export function setActivePersona(workspaceId: string, active?: ActivePersona): void {
	const saved = read();
	if (active) saved[workspaceId] = active;
	else delete saved[workspaceId];
	mkdirSync(path.dirname(file()), { recursive: true, mode: 0o700 });
	writeFileAtomic(file(), JSON.stringify(saved));
}
