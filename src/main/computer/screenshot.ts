import { nativeImage } from 'electron';
import { driverCall, DRIVER_SESSION } from './driver';

// Long edge of the screenshot the model sees; the driver maps its x/y back to the screen.
const SCREENSHOT_EDGE = 1366;

/** The full screen as the model sees it, as a JPEG to keep each image small; scale turns its pixels into screen points. */
export async function screenshot(
	signal?: AbortSignal
): Promise<{ text: string; base64: string; mimeType: string; scale: number }> {
	const reply = await driverCall(
		'get_desktop_state',
		{ session: DRIVER_SESSION, max_image_dimension: SCREENSHOT_EDGE },
		signal
	);
	const image = reply.images?.[0];
	if (reply.isError || !image) throw new Error(reply.text || 'The screen could not be captured.');
	const jpeg = nativeImage.createFromBuffer(Buffer.from(image.base64, 'base64')).toJPEG(80);
	// The driver reports the sizes as "desktop screenshot 1365x768 px (screen 1920x1080 pts @ 2x)".
	const size = /(\d+)x\d+ px \(screen (\d+)x\d+ pts/.exec(reply.text);
	const scale = size ? Number(size[2]) / Number(size[1]) : 1;
	return { text: reply.text, base64: jpeg.toString('base64'), mimeType: 'image/jpeg', scale };
}
