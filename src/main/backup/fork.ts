import path from 'node:path';
import { utilityProcess, type UtilityProcess } from 'electron';
import { CORE_PLUGIN_ID } from '../../shared/plugin_types';
import type { StorageOperation } from '../../shared/storage_types';
import { commandEnvironment } from '../agent/execution/environment';
import { pluginScripts } from '../plugins';
import { rewriteTaskPrompts } from '../tasks/tasks_rewrite';
import { userDataLocation } from '../shared/user_data_location';
import { storageProviders } from '../storage/providers';
import { normalizeStoragePaths } from '../storage/storage_paths';
import { getStorageSettings } from './store';
import { assignRoots } from './assign';
import { backupPaths } from './paths';
import { requireUnrestrictedNetwork } from '../privacy/state';
import { convertVault } from '../vault/convert';
import { vaultKey } from '../vault/key';
import { isVaultEnabled, sealedVaultKey } from '../vault/state';

let active: UtilityProcess | undefined;

/** Kills the running STORAGE script, if any. */
export function stopSync(): void {
	active?.kill();
}

/** Runs the selected STORAGE script in a utility process and returns its result. */
export async function forkSync<T>(operation: StorageOperation): Promise<T> {
	requireUnrestrictedNetwork();
	const settings = getStorageSettings();
	const script = pluginScripts('STORAGE').find((entry) => entry.name === settings.serviceId);
	if (!script) throw new Error('Select a storage service for backup.');
	const provider = storageProviders.resolve(settings.providerId);
	const roots = assignRoots(normalizeStoragePaths(backupPaths(settings), Infinity));
	if (!roots.length) {
		throw new Error(
			operation === 'backup'
				? 'Select at least one folder to upload.'
				: 'Select at least one folder to download into.'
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
		child.once('exit', (code) => reject(new Error(`${script.title} exited with code ${code}.`)));
		child.postMessage({
			operation,
			provider,
			roots,
			protectedRoot: userDataLocation(),
			vaultKey: key,
			maxFileMb: settings.maxFileMb,
			excludePatterns: settings.excludePatterns,
		});
	}).finally(() => {
		active = undefined;
	});
	if (operation === 'restore' && isVaultEnabled()) {
		convertVault();
		// A restored tasks store follows the vault's current state like any other restored file.
		rewriteTaskPrompts();
	}
	if (reply.error !== undefined) throw new Error(reply.error);
	return reply.result as T;
}
