import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { safeStorage } from 'electron';
import type { CaseServices } from '../../shared/case';
import type { Workspace } from '../workspaces/types';

// The outside services a case uses with the firm's own keys: a screening service and a link
// scanner. Keys are sealed with the system keystore and never leave main except to that service.
interface Saved {
	screening?: { service: 'opensanctions'; key: string };
	scanning?: { service: 'urlscan' | 'virustotal'; key: string };
}

const file = (workspace: Workspace): string => path.join(workspace.case ?? '', 'services.json');

function load(workspace: Workspace): Saved {
	if (!workspace.case || !existsSync(file(workspace))) return {};
	return JSON.parse(safeStorage.decryptString(readFileSync(file(workspace)))) as Saved;
}

export function caseServices(workspace: Workspace): CaseServices {
	const saved = load(workspace);
	return { screening: saved.screening?.service ?? null, scanning: saved.scanning?.service ?? null };
}

export function caseServiceKey<K extends keyof Saved>(workspace: Workspace, kind: K): NonNullable<Saved[K]> {
	const entry = load(workspace)[kind];
	if (!entry) throw new Error(`Set up a ${kind === 'screening' ? 'screening service' : 'link scanner'} for this case in Settings → Workspaces first.`);
	return entry as NonNullable<Saved[K]>;
}

// An empty key removes the service.
export function setCaseService(workspace: Workspace, kind: keyof Saved, service: string, key: string): void {
	if (!workspace.case) throw new Error('Only a sealed case uses screening and scanning services.');
	const saved = load(workspace);
	if (!key) delete saved[kind];
	else if (kind === 'screening' && service === 'opensanctions') saved.screening = { service, key };
	else if (kind === 'scanning' && (service === 'urlscan' || service === 'virustotal')) saved.scanning = { service, key };
	else throw new Error('Unknown service.');
	mkdirSync(workspace.case, { recursive: true, mode: 0o700 });
	writeFileSync(file(workspace), safeStorage.encryptString(JSON.stringify(saved)), { mode: 0o600 });
}
