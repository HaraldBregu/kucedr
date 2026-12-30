import { existsSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { userDataLocation } from './user_data_location';

// Kucedr's folders and files that hold keys, tokens and sign-ins, under its data folder.
export const SECRET_STORES: readonly (readonly string[])[] = [
	['providers'],
	['mcp'],
	['credentials'],
	['settings'],
	['logs'],
	['terminal'],
	['agents'],
	['browser'],
	['agent-browser'],
	['plugins', 'settings.json'],
	['coder', 'credentials.json'],
];

// What the coder folder holds besides the coding harnesses' homes, which keep their own sign-ins.
export const CODER_SHARED = ['sessions', 'workspaces', 'projects.json', 'settings.json'];

export function secretStores(): string[] {
	const installed = path.join(os.homedir(), '.kucedr');
	const whatsapp = path.join(os.homedir(), '.kucedr-whatsapp');
	return [
		...SECRET_STORES.map((segments) => path.join(userDataLocation(), ...segments)),
		...(process.defaultApp && existsSync(installed) ? [installed] : []),
		// The sign-in and messages of the WhatsApp plugin; the media it downloads there is meant to be read.
		...(existsSync(whatsapp) ? readdirSync(whatsapp) : []).filter((name) => name !== 'media').map((name) => path.join(whatsapp, name)),
	];
}
