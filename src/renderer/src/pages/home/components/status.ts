import i18next, { type TFunction } from 'i18next';
import type { AgentMessage, AgentRunState } from '../context';

const runStateLabels: Record<AgentRunState, string> = {
	idle: 'Ready',
	thinking: 'Thinking',
	reasoning: 'Thinking',
	using_tools: 'Using tools',
	awaiting_input: 'Awaiting input',
	answering: 'Answering',
	completed: 'Completed',
	cancelled: 'Cancelled',
	error: 'Error',
};

export function isRunningState(state: AgentRunState): boolean {
	return (
		state === 'thinking' ||
		state === 'reasoning' ||
		state === 'using_tools' ||
		state === 'awaiting_input' ||
		state === 'answering'
	);
}

function elapsedSeconds(message: AgentMessage): number | undefined {
	if (message.startedAtMs === undefined || message.completedAtMs === undefined) {
		return undefined;
	}

	return Math.max(1, Math.ceil((message.completedAtMs - message.startedAtMs) / 1000));
}

export function statusLabel(
	message: AgentMessage,
	toolSelection?: { selecting: string; selected: (names: string) => string },
	t: TFunction = i18next.t
): string {
	if (message.toolSelection && toolSelection) {
		if (message.toolSelection.state === 'selecting') return toolSelection.selecting;
		const visible = message.toolSelection.names.slice(0, 3);
		const overflow = message.toolSelection.names.length - visible.length;
		const names = `${visible.join(', ')}${overflow > 0 ? ` +${overflow}` : ''}`;
		return toolSelection.selected(names);
	}
	if (message.state === 'answering' && message.tools.length > 0) {
		return t('chat.status.answeringWithResults', 'Answering with tool results');
	}

	if (message.state === 'completed') {
		const count = elapsedSeconds(message);
		if (message.tools.length > 0) {
			return count ? t('chat.status.finishedIn', { count, defaultValue: 'Finished in {{count}} seconds' }) : t('chat.status.finished', 'Finished');
		}
		return count ? t('chat.status.thoughtFor', { count, defaultValue: 'Thought for {{count}} seconds' }) : t('chat.status.thoughtMoment', 'Thought for a moment');
	}

	return t(`chat.status.states.${message.state}`, { defaultValue: runStateLabels[message.state] });
}
