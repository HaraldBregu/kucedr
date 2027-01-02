import type { CodingApi } from '../shared/api_types';
import { CodingChannels } from '../shared/ipc_channels_definitions';
import { isCodingSettings } from '../shared/coding_types';
import { typedInvokeUnwrap, typedOn } from '../shared/ipc_types';

export const coding: CodingApi = {
	setApiKey: (key, runtime, provider) => typedInvokeUnwrap(CodingChannels.setApiKey, key, runtime, provider),
	savedKeys: () => typedInvokeUnwrap(CodingChannels.savedKeys),
	listHarnesses: (versions) => typedInvokeUnwrap(CodingChannels.listHarnesses, versions),
	getSettings: (runtime) => typedInvokeUnwrap(CodingChannels.getSettings, runtime),
	saveSettings: (settings) => {
		if (!isCodingSettings(settings)) throw new Error('Invalid coding settings.');
		return typedInvokeUnwrap(CodingChannels.saveSettings, settings);
	},
	listModels: (runtime, terminal) => typedInvokeUnwrap(CodingChannels.listModels, runtime, terminal),
	listCommands: (runtime) => typedInvokeUnwrap(CodingChannels.listCommands, runtime),
	connect: (onEvent, runtime) => {
		const unsubscribe = typedOn(CodingChannels.authEvent, (event) => onEvent?.(event));
		return typedInvokeUnwrap(CodingChannels.connect, runtime).finally(unsubscribe);
	},
	cancelLogin: () => typedInvokeUnwrap(CodingChannels.cancelLogin),
	answerLogin: (answer, provider) => typedInvokeUnwrap(CodingChannels.answerLogin, answer, provider),
	disconnect: (runtime, account) => typedInvokeUnwrap(CodingChannels.disconnect, runtime, account),
	onAccountChanged: (listener) => typedOn(CodingChannels.accountChanged, listener),
	activity: () => typedInvokeUnwrap(CodingChannels.activity),
	onActivityChanged: (listener) => typedOn(CodingChannels.activityChanged, () => listener()),
	respondActivity: (requestId, approved) =>
		typedInvokeUnwrap(CodingChannels.activityRespond, requestId, approved === true),
	stopActivity: (sessionId) => typedInvokeUnwrap(CodingChannels.activityStop, sessionId),
	resumeActivity: (sessionId) => typedInvokeUnwrap(CodingChannels.activityResume, sessionId),
	sendActivity: (sessionId, text) => typedInvokeUnwrap(CodingChannels.activitySend, sessionId, text),
	deleteActivity: (sessionId) => typedInvokeUnwrap(CodingChannels.activityDelete, sessionId),
	activityLog: (sessionId) => typedInvokeUnwrap(CodingChannels.activityLog, sessionId),
};

export const coder = coding;
