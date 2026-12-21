import { setWorkspaceImage } from './image';
import { workspaceEntry } from './entry';

export function setWorkspacePreset(id: string, preset: number): void {
	setWorkspaceImage(id);
	const { record, save } = workspaceEntry(id);
	record.preset = preset;
	save();
}
