export async function openDevice(constraints: MediaStreamConstraints): Promise<void> {
	const stream = await navigator.mediaDevices.getUserMedia(constraints).catch(() => null);
	stream?.getTracks().forEach((track) => track.stop());
}
