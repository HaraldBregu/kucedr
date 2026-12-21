import { useEffect, useState } from 'react';
import type { WorkspaceInfo } from '@shared/workspaces_types';

// Every workspace, kept current, for naming the one a bot belongs to.
export function useWorkspaces(): WorkspaceInfo[] {
	const [workspaces, setWorkspaces] = useState<WorkspaceInfo[]>([]);
	useEffect(() => {
		const load = (): void =>
			void window.workspaces
				.list()
				.then((state) => setWorkspaces(state.workspaces))
				.catch(() => undefined);
		load();
		return window.workspaces.onChanged(load);
	}, []);
	return workspaces;
}
