import type { CuaDriverLike } from '@trycua/cua-driver';
import { DRIVER_ENV } from './env';

// Runs in a utility process, so a crash in the native driver never takes down the app. Each
// message is one driver tool call; the reply carries its text and whether it failed.
Object.assign(process.env, DRIVER_ENV);
let driver: CuaDriverLike | Error;
try {
	const sdk: typeof import('@trycua/cua-driver') = await import(
		import.meta.resolve('@trycua/cua-driver').replace('/app.asar/', '/app.asar.unpacked/')
	);
	driver = sdk.CuaDriver.create({ embedded: true, claudeCodeCompatibility: false });
} catch (error) {
	driver = error instanceof Error ? error : new Error(String(error));
}

process.parentPort.on('message', ({ data }) => {
	const { id, tool, args } = data as { id: number; tool: string; args: Record<string, unknown> };
	if (driver instanceof Error)
		return process.parentPort.postMessage({ id, text: `The desktop driver did not start: ${driver.message}`, isError: true });
	driver.callTool(tool, JSON.stringify(args)).then(
		(result) =>
			process.parentPort.postMessage({
				id,
				text: result.text,
				isError: result.isError,
				images: result.images.map((image) => ({ mimeType: image.mimeType, base64: image.dataBase64 })),
				json: result.structuredJson,
			}),
		(error: unknown) => process.parentPort.postMessage({ id, text: error instanceof Error ? error.message : String(error), isError: true })
	);
});
