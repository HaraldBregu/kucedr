import { Fragment, useCallback, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { DEFAULT_WORKSPACE, type WorkspacesState } from '@shared/workspaces_types';
import { active } from './active';
import { SpacesContext } from './context';
import { forgetSpace } from './forget';
import { scoped } from './scoped';
import { readPersistedChatSessionId } from '@/contexts/chat-session';
import { restoreUnsent } from '@/pages/home/bots/restore';
import { Shells } from '@/pages/home/terminal/Shells';

export function SpacesGate({ children }: { readonly children: ReactNode }): ReactElement | null {
	const navigate = useNavigate();
	const [state, setState] = useState<WorkspacesState>();
	const refresh = useCallback(
		() =>
			(window.workspaces?.list() ?? Promise.reject())
				.then((next) => {
					active.id = next.current;
					// Asked for before the page opens the chat, so main knows its bot by then.
					void restoreUnsent(readPersistedChatSessionId()).catch(() => undefined);
					setState(next);
				})
				.catch(() => setState((value) => value ?? { current: DEFAULT_WORKSPACE, workspaces: [] })),
		[]
	);
	const select = useCallback((id: string) => window.workspaces.select(id), []);
	useEffect(() => {
		void refresh();
		return window.workspaces?.onChanged(() => void refresh());
	}, [refresh]);
	useEffect(
		() =>
			window.agent.onOpenSession(({ sessionId, workspaceId }) => {
				if (workspaceId === active.id) return;
				localStorage.setItem(scoped('chat-session-id', workspaceId), sessionId);
				navigate('/home', { state: { workspace: workspaceId } });
				void select(workspaceId);
			}),
		[navigate, select]
	);
	const known = useRef<string[]>([]);
	useEffect(() => {
		const ids = state?.workspaces.map(({ id }) => id) ?? [];
		for (const id of known.current) if (!ids.includes(id)) forgetSpace(id);
		known.current = ids;
	}, [state]);
	if (!state) return null;
	return (
		<SpacesContext.Provider value={{ ...state, select }}>
			<Shells>
				<Fragment key={state.current}>{children}</Fragment>
			</Shells>
		</SpacesContext.Provider>
	);
}
