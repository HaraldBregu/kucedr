import { execFile } from 'node:child_process';
import type { LockState } from '../../shared/lock';
import { loadTranslations } from '../i18n';
import { getLanguage } from '../settings_store';
import { getLock, unlocked } from './state';

/**
 * Windows Hello is reached through the WinRT UserConsentVerifier. Electron exposes no
 * Windows Hello API, and the PowerShell bridge below needs no extra dependency:
 * `powershell.exe` (Windows-only) runs the WinRT call and prints an integer result.
 */
const POWERSHELL = 'powershell.exe';
const AVAILABILITY_KEY = 'KUCEDR_AVAILABILITY=';
const VERIFICATION_KEY = 'KUCEDR_VERIFICATION=';

/** 0 is UserConsentVerifierAvailability.Available. */
export function parseAvailability(stdout: string): number {
	const line = stdout.split(/\r?\n/).find((entry) => entry.includes(AVAILABILITY_KEY));
	if (!line) return -1;
	return Number(line.slice(line.indexOf(AVAILABILITY_KEY) + AVAILABILITY_KEY.length).trim());
}

/** 0 is UserConsentVerificationResult.Verified. */
export function parseVerification(stdout: string): number {
	const line = stdout.split(/\r?\n/).find((entry) => entry.includes(VERIFICATION_KEY));
	if (!line) return -1;
	return Number(line.slice(line.indexOf(VERIFICATION_KEY) + VERIFICATION_KEY.length).trim());
}

let availabilityKnown = false;
let availabilityAvailable = false;

export function helloAvailable(): boolean {
	return availabilityKnown && availabilityAvailable;
}

function runScript(script: string): Promise<string> {
	return new Promise((resolve, reject) => {
		execFile(
			POWERSHELL,
			['-NoProfile', '-NonInteractive', '-Command', script],
			{ timeout: 20_000, windowsHide: true },
			(error, stdout) => {
				if (error) reject(error);
				else resolve(String(stdout));
			}
		);
	});
}

const availabilityScript = [
	'$u=[Windows.Security.Credentials.UI.UserConsentVerifier,Windows.Security.Credentials.UI,ContentType=WindowsRuntime]',
	'$r=[Windows.Security.Credentials.UI.UserConsentVerifier]::CheckAvailabilityAsync().GetAwaiter().GetResult()',
	`Write-Output '${AVAILABILITY_KEY}'+[int]$r`,
].join(';');

/** Returns whether Windows Hello is available to this user now and caches it for the lock screens. */
export async function checkHelloAvailability(): Promise<boolean> {
	if (process.platform !== 'win32') return false;
	try {
		availabilityAvailable = parseAvailability(await runScript(availabilityScript)) === 0;
	} catch {
		availabilityAvailable = false;
	}
	availabilityKnown = true;
	return availabilityAvailable;
}

function verificationScript(message: string): string {
	const safe = message.replace(/'/g, "''");
	return [
		'$u=[Windows.Security.Credentials.UI.UserConsentVerifier,Windows.Security.Credentials.UI,ContentType=WindowsRuntime]',
		`$r=[Windows.Security.Credentials.UI.UserConsentVerifier]::RequestVerificationAsync('${safe}').GetAwaiter().GetResult()`,
		`Write-Output '${VERIFICATION_KEY}'+[int]$r`,
	].join(';');
}

async function verifiedNow(): Promise<boolean> {
	const { lock } = loadTranslations(getLanguage(), 'main') as unknown as {
		lock: { touchIdReason: string };
	};
	try {
		return parseVerification(await runScript(verificationScript(lock.touchIdReason))) === 0;
	} catch {
		return false;
	}
}

export async function unlockWithHello(): Promise<LockState> {
	const state = getLock();
	if (!state.locked || !state.hello || !state.helloAvailable) return state;
	if (!(await verifiedNow())) return getLock();
	return unlocked();
}