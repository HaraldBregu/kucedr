import { systemPreferences } from 'electron';

export async function askForRecording(source: 'microphone' | 'camera' | 'screen'): Promise<void> {
	if (
		process.platform === 'win32' &&
		source !== 'screen' &&
		['denied', 'restricted'].includes(systemPreferences.getMediaAccessStatus(source))
	)
		throw new Error(`Windows blocks the ${source} for Kucedr. The user can allow it in Settings > Permissions.`);
	if (process.platform !== 'darwin') return;
	if (source === 'camera' && !(await systemPreferences.askForMediaAccess('camera')))
		throw new Error('macOS blocks the camera for Kucedr. The user can allow it in Settings > Permissions.');
	const sound = await systemPreferences.askForMediaAccess('microphone');
	if (source === 'microphone' && !sound)
		throw new Error('macOS blocks the microphone for Kucedr. The user can allow it in Settings > Permissions.');
}
