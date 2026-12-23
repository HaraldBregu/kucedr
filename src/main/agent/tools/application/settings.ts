import {
	getAgentMessaging,
	getChatTextSize,
	getFont,
	getKeepAwake,
	getLanguage,
	getNotificationsEnabled,
	getSoundFeedbackEnabled,
	getTheme,
	getTrayEnabled,
	getUpdateChannel,
	getZoomFactor,
} from '../../../settings_store';

export function settings() {
	return {
		theme: getTheme(),
		language: getLanguage(),
		font: getFont(),
		chatTextSize: getChatTextSize(),
		zoomFactor: getZoomFactor(),
		tray: getTrayEnabled(),
		keepAwake: getKeepAwake(),
		notifications: getNotificationsEnabled(),
		soundFeedback: getSoundFeedbackEnabled(),
		agentMessaging: getAgentMessaging(),
		updateChannel: getUpdateChannel(),
	};
}
