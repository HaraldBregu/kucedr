import { DRIVER_ENV } from './env';

// Runs in a utility process, so a crash in the native driver never takes down the app. Each
// message is one driver tool call; the reply carries its text and whether it failed.
Object.assign(process.env, DRIVER_ENV);
const { CuaDriver } = await import('@trycua/cua-driver');
const driver = CuaDriver.create({ embedded: true, claudeCodeCompatibility: false });

process.parentPort.on('message', ({ data }) => {
	const { id, tool, args } = data as { id: number; tool: string; args: Record<string, unknown> };
	driver.callTool(tool, JSON.stringify(args)).then(
		(result) => process.parentPort.postMessage({ id, text: result.text, isError: result.isError }),
		(error: unknown) => process.parentPort.postMessage({ id, text: error instanceof Error ? error.message : String(error), isError: true })
	);
});
