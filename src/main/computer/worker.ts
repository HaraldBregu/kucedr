import { DRIVER_ENV } from './env';

// Runs in a utility process, so a crash in the native driver never takes down the app. Each
// message is one driver tool call; the reply carries its text and whether it failed.
Object.assign(process.env, DRIVER_ENV);
const driver = await import(
	import.meta.resolve('@trycua/cua-driver').replace('/app.asar/', '/app.asar.unpacked/')
)
	.then(({ CuaDriver }: typeof import('@trycua/cua-driver')) =>
		CuaDriver.create({ embedded: true, claudeCodeCompatibility: false })
	)
	.catch((error: unknown) => (error instanceof Error ? error : new Error(String(error))));

process.parentPort.on('message', ({ data }) => {
	const { id, tool, args } = data as { id: number; tool: string; args: Record<string, unknown> };
	if (driver instanceof Error)
		return process.parentPort.postMessage({ id, text: `The desktop driver did not start: ${driver.message}`, isError: true });
	driver.callTool(tool, JSON.stringify(args)).then(
		(result) => process.parentPort.postMessage({ id, text: result.text, isError: result.isError }),
		(error: unknown) => process.parentPort.postMessage({ id, text: error instanceof Error ? error.message : String(error), isError: true })
	);
});
