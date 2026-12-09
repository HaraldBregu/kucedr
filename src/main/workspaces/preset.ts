import { setWorkspaceImage } from './image';
import { readWorkspaces } from './read';
import { writeWorkspaces } from './write';

export function setWorkspacePreset(id: string, preset: number): void {
	setWorkspaceImage(id);
	const records = readWorkspaces();
	const record = records.find((entry) => entry.id === id);
	if (!record) throw new Error('Workspace not found.');
	record.preset = preset;
	writeWorkspaces(records);
}
