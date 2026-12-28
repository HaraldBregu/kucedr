import {
	agentProfileStorePath,
	getAgentProfileDocument,
	setAgentProfileDocument,
} from '../agent/agent_profiles';
import { DEFAULT_TASK_STATE, type PersistedTaskState, type TaskSchedule } from './tasks_types';

export const taskStorePath = agentProfileStorePath('tasks');

export function getTaskState(): PersistedTaskState {
	const {
		llm: _llm,
		textToText: _textToText,
		textToSpeech: _textToSpeech,
		speechToText: _speechToText,
		realtimeVoice: _realtimeVoice,
		image: _image,
		audio: _audio,
		video: _video,
		tools: _tools,
		mcpTools: _mcpTools,
		...stored
	} = getAgentProfileDocument('tasks') as Partial<PersistedTaskState> & Record<string, unknown>;
	return {
		...DEFAULT_TASK_STATE,
		...stored,
		// A task saved switched off, before tasks had no switch, waits for the user's approval instead of starting to run.
		schedules: (stored.schedules ?? []).map(({ enabled, ...schedule }: TaskSchedule & { enabled?: boolean }) =>
			enabled === false ? { ...schedule, pending: true as const } : schedule
		),
	};
}

export function setTaskState(value: PersistedTaskState): void {
	setAgentProfileDocument('tasks', { ...getAgentProfileDocument('tasks'), ...value });
}
