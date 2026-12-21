import { memories } from './all';

export async function dropMemory(folder: string): Promise<void> {
	const memory = memories.get(folder);
	memories.delete(folder);
	await memory?.stop();
}
