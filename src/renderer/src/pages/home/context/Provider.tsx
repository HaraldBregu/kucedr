import { useCallback, useReducer, useRef, type ReactElement, type ReactNode } from 'react';
import type { AgentChatAction } from './actions';
import { agentChatReducer } from './reducer';
import { initialAgentChatState } from './state';
import { HomeAgentContext } from './context';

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
	const frame = useRef(0);
	const dispatchChat = useCallback((action: AgentChatAction): void => {
		const flush = (): void => {
			window.cancelAnimationFrame(frame.current);
			frame.current = 0;
			for (const next of queued.current.splice(0)) dispatch(next);
		};
		if (
			action.type === 'apply_response_event' &&
			(action.event.type === 'text_delta' || action.event.type === 'tool_call_args_delta')
		) {
			queued.current.push(action);
			frame.current ||= window.requestAnimationFrame(flush);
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
