export async function getMicrophoneConstraints(
	constraints: MediaTrackConstraints = {}
): Promise<MediaTrackConstraints> {
	const inputId = await window.app.getMicrophoneInputId();
	if (inputId === 'default') return constraints;
	const devices = await navigator.mediaDevices.enumerateDevices();
	const present = devices.some((device) => device.kind === 'audioinput' && device.deviceId === inputId);
	return present ? { ...constraints, deviceId: { exact: inputId } } : constraints;
}
