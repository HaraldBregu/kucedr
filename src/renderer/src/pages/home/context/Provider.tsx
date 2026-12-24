import { useCallback, useReducer, useRef, type ReactElement, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import type { AgentChatAction } from './actions';
import { agentChatReducer } from './reducer';
import { initialAgentChatState } from './state';
import { HomeAgentContext } from './context';
import { onBeat } from '@/lib/beat';

export function Provider({
	children,
}: {
	readonly children: ReactNode;
}): ReactElement {
	const [chatState, dispatch] = useReducer(
		agentChatReducer,
		initialAgentChatState
	);
	const queued = useRef<AgentChatAction[]>([]);
	const dispatchChat = useCallback((action: AgentChatAction): void => {
		const flush = (): void => {
			for (const next of queued.current.splice(0)) dispatch(next);
		};
		if (
			action.type === 'apply_response_event' &&
			(action.event.type === 'text_delta' || action.event.type === 'tool_call_args_delta')
		) {
			if (queued.current.push(action) === 1)
				onBeat(() => (document.hidden ? window.requestAnimationFrame(flush) : flushSync(flush)));
			return;
		}
		flush();
		dispatch(action);
	}, []);

	return (
		<HomeAgentContext.Provider value={{ chatState, dispatchChat }}>
			{children}
		</HomeAgentContext.Provider>
	);
}
