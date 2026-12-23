import path from 'node:path';
import { utilityProcess, type UtilityProcess } from 'electron';
import { CORE_PLUGIN_ID } from '../../shared/plugin_types';
import type { StorageOperation } from '../../shared/storage_types';
import { commandEnvironment } from '../agent/execution/environment';
import { pluginScripts } from '../plugins';
import { userDataLocation } from '../shared/user_data_location';
import { storageProviders } from '../storage/providers';
import { normalizeStoragePaths } from '../storage/storage_paths';
import { getStorageSettings } from './store';
import { assignRoots } from './assign';
import { backupPaths } from './paths';
import { requireUnrestrictedNetwork } from '../privacy/state';
import { vaultKey } from '../vault/key';
import { sealRestored, sealedVaultKey } from '../vault/state';
import { phrase } from '../phrase';

let active: UtilityProcess | undefined;

/** Kills the running STORAGE script, if any. */
export function stopSync(): void {
	active?.kill();
}

/** Runs the selected STORAGE script in a utility process and returns its result. */
export async function forkSync<T>(
	operation: StorageOperation,
	held?: { path: string; folders: string[] }
): Promise<T> {
	requireUnrestrictedNetwork();
	const settings = getStorageSettings();
	const script = pluginScripts('STORAGE').find((entry) => entry.name === settings.serviceId);
	if (!script) throw new Error(phrase('backupChooseService'));
	const provider = storageProviders.resolve(settings.providerId);
	const roots = assignRoots(normalizeStoragePaths(backupPaths(settings, operation), Infinity));
	if (!roots.length) {
		throw new Error(
			operation === 'backup'
				? phrase('backupChooseUpload')
				: phrase('backupChooseDownload')
		);
	}
	const key =
		script.plugin.id === CORE_PLUGIN_ID &&
		operation === 'backup' &&
		provider.passphrase &&
		sealedVaultKey()
			? vaultKey().toString('base64')
			: undefined;
	const child = utilityProcess.fork(
		path.join(script.directory, ...script.metadata.entry.split('/')),
		[],
		{
			cwd: script.directory,
			serviceName: `${script.title} (${script.plugin.name})`,
			env: commandEnvironment(),
		}
	);
	active = child;
	const reply = await new Promise<{ result?: T; error?: string }>((resolve, reject) => {
		child.once('message', (message: { result?: T; error?: string }) => {
			child.kill();
			resolve(message);
		});
		child.once('exit', (code) => reject(new Error(phrase('scriptExited', { title: script.title, code }))));
		child.postMessage({
			operation,
			provider,
			roots,
			protectedRoot: userDataLocation(),
			vaultKey: key,
			held,
			maxFileMb: settings.maxFileMb,
			excludePatterns: settings.excludePatterns,
		});
	}).finally(() => {
		active = undefined;
		if (operation !== 'restore') return;
		try {
			sealRestored();
		} catch (error) {
			console.warn('[backup] Restored files could not all be encrypted; Kucedr tries again at the next start:', error);
		}
	});
	if (reply.error !== undefined) throw new Error(reply.error);
	return reply.result as T;
}
