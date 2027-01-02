import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { running } from '../channels/running';
import { stopChannel } from '../channels/stop';
import { pluginWorkers } from './plugins_workers';

/** Ends what runs in a plugin's folder, which Windows neither moves nor deletes before; waits five seconds at most. */
export async function stopPlugin(id: string, directory: string): Promise<void> {
	for (const channel of [...running.keys()])
		if (channel === id || channel.startsWith(`${id}:`)) stopChannel(channel);
	for (let tries = 100; tries > 0; tries -= 1) {
		const left = [...pluginWorkers].filter(({ folder }) => `${folder}${path.sep}`.startsWith(`${directory}${path.sep}`));
		if (left.length === 0) return;
		for (const { stop } of left) stop();
		await sleep(50);
	}
}
