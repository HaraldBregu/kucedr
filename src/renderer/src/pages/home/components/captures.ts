import type { CaseCapture } from '@shared/case';

const reading = new Map<string, Promise<ReadonlyMap<string, CaseCapture>>>();

export function capturesOf(workspace: string): Promise<ReadonlyMap<string, CaseCapture>> {
	let read = reading.get(workspace);
	if (!read) {
		read = window.workspaces
			.caseInfo(workspace)
			.then(({ captures }) => new Map(captures.map((capture) => [capture.id, capture])))
			.finally(() => reading.delete(workspace));
		reading.set(workspace, read);
	}
	return read;
}
