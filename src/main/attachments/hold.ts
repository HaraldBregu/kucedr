import { drafted } from './drafted';
import { held } from './held';
import { unpickFiles } from './unpick';

export function holdFiles(drafts: Readonly<Record<string, readonly string[]>>): void {
	held.drafts = drafts;
	unpickFiles(
		held.waiting
			.splice(0)
			.filter(({ sessionId, file }) => !drafted(sessionId).includes(file))
			.map(({ file }) => file)
	);
}
