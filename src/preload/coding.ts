import type { CodingApi } from '../shared/api_types';
import { CodingChannels } from '../shared/ipc_channels_definitions';
import {
	isCodingProjectInstructionsUpdate,
	isCodingProjectCreate,
	isCodingProjectFilePath,
	isCodingMarkdownFileName,
	isCodingRunRequest,
	isCodingSettings,
} from '../shared/coding_types';
import { isCoderLayout } from '../shared/coder_layout';
import { typedInvokeUnwrap, typedOn } from '../shared/ipc_types';

export const coding: CodingApi = {
	setApiKey: (key, runtime, provider) => typedInvokeUnwrap(CodingChannels.setApiKey, key, runtime, provider),
	savedKeys: () => typedInvokeUnwrap(CodingChannels.savedKeys),
	listHarnesses: () => typedInvokeUnwrap(CodingChannels.listHarnesses),
	pickDirectory: () => typedInvokeUnwrap(CodingChannels.pickDirectory),
	respond: (runId, requestId, response) =>
		typedInvokeUnwrap(CodingChannels.respond, runId, requestId, response),
	saveSessionSettings: (projectId, sessionId, settings) =>
		typedInvokeUnwrap(CodingChannels.saveSessionSettings, projectId, sessionId, settings),
	getSettings: (runtime) => typedInvokeUnwrap(CodingChannels.getSettings, runtime),
	saveSettings: (settings) => {
		if (!isCodingSettings(settings)) throw new Error('Invalid coding settings.');
		return typedInvokeUnwrap(CodingChannels.saveSettings, settings);
	},
	getLayout: () => typedInvokeUnwrap(CodingChannels.getLayout),
	saveLayout: (layout) => {
		if (!isCoderLayout(layout)) throw new Error('Invalid Coder layout.');
		return typedInvokeUnwrap(CodingChannels.saveLayout, layout);
	},
	listModels: (runtime) => typedInvokeUnwrap(CodingChannels.listModels, runtime),
	listProjects: () => typedInvokeUnwrap(CodingChannels.listProjects),
	addProject: (input) => {
		if (input === undefined) return typedInvokeUnwrap(CodingChannels.addProject);
		if (!isCodingProjectCreate(input)) throw new Error('Invalid Coder workspace configuration.');
		return typedInvokeUnwrap(CodingChannels.addProject, input);
	},
	updateProject: (projectId, input) => {
		const id = typeof projectId === 'string' ? projectId.trim() : '';
		if (!id || !isCodingProjectCreate(input))
			throw new Error('Invalid Coder workspace configuration.');
		return typedInvokeUnwrap(CodingChannels.updateProject, id, input);
	},
	openProject: (projectId) => {
		const normalizedProjectId = typeof projectId === 'string' ? projectId.trim() : '';
		if (!normalizedProjectId) throw new Error('Invalid coding project id.');
		return typedInvokeUnwrap(CodingChannels.openProject, normalizedProjectId);
	},
	removeProject: (projectId) => {
		const normalizedProjectId = typeof projectId === 'string' ? projectId.trim() : '';
		if (!normalizedProjectId) throw new Error('Invalid coding project id.');
		return typedInvokeUnwrap(CodingChannels.removeProject, normalizedProjectId);
	},
	readProjectFile: (projectId, filePath) => {
		const normalizedProjectId = typeof projectId === 'string' ? projectId.trim() : '';
		if (!normalizedProjectId || !isCodingProjectFilePath(filePath)) {
			throw new Error('Invalid coding project file path.');
		}
		return typedInvokeUnwrap(CodingChannels.readProjectFile, normalizedProjectId, filePath);
	},
	listProjectFiles: (projectId) => {
		const normalizedProjectId = typeof projectId === 'string' ? projectId.trim() : '';
		if (!normalizedProjectId) throw new Error('Invalid coding project id.');
		return typedInvokeUnwrap(CodingChannels.listProjectFiles, normalizedProjectId);
	},
	listMarkdownFiles: (projectId) => {
		const id = typeof projectId === 'string' ? projectId.trim() : '';
		if (!id) throw new Error('Invalid coding project id.');
		return typedInvokeUnwrap(CodingChannels.listMarkdownFiles, id);
	},
	readMarkdownFile: (projectId, fileName) => {
		const id = typeof projectId === 'string' ? projectId.trim() : '';
		if (!id || !isCodingMarkdownFileName(fileName))
			throw new Error('Invalid coding Markdown file.');
		return typedInvokeUnwrap(CodingChannels.readMarkdownFile, id, fileName);
	},
	createMarkdownFile: (projectId, fileName) => {
		const id = typeof projectId === 'string' ? projectId.trim() : '';
		if (!id || !isCodingMarkdownFileName(fileName))
			throw new Error('Invalid coding Markdown file.');
		return typedInvokeUnwrap(CodingChannels.createMarkdownFile, id, fileName);
	},
	deleteMarkdownFile: (projectId, fileName) => {
		const id = typeof projectId === 'string' ? projectId.trim() : '';
		if (!id || !isCodingMarkdownFileName(fileName))
			throw new Error('Invalid coding Markdown file.');
		return typedInvokeUnwrap(CodingChannels.deleteMarkdownFile, id, fileName);
	},
	saveMarkdownFile: (projectId, filePath, content, expectedContent) => {
		const id = typeof projectId === 'string' ? projectId.trim() : '';
		if (
			!id ||
			!isCodingMarkdownFileName(filePath) ||
			typeof content !== 'string' ||
			typeof expectedContent !== 'string'
		)
			throw new Error('Invalid coding Markdown file.');
		return typedInvokeUnwrap(
			CodingChannels.saveMarkdownFile,
			id,
			filePath,
			content,
			expectedContent
		);
	},
	createProjectFile: (projectId, filePath) => {
		const normalizedProjectId = typeof projectId === 'string' ? projectId.trim() : '';
		if (!normalizedProjectId || !isCodingProjectFilePath(filePath)) {
			throw new Error('Invalid coding project file path.');
		}
		return typedInvokeUnwrap(
			CodingChannels.createProjectFile,
			normalizedProjectId,
			filePath.trim()
		);
	},
	getProjectInstructions: (projectId, runtime) => {
		const normalizedProjectId = typeof projectId === 'string' ? projectId.trim() : '';
		if (!normalizedProjectId) throw new Error('Invalid coding project id.');
		return runtime === undefined
			? typedInvokeUnwrap(CodingChannels.getProjectInstructions, normalizedProjectId)
			: typedInvokeUnwrap(CodingChannels.getProjectInstructions, normalizedProjectId, runtime);
	},
	saveProjectInstructions: (projectId, update, runtime) => {
		const normalizedProjectId = typeof projectId === 'string' ? projectId.trim() : '';
		if (!normalizedProjectId) throw new Error('Invalid coding project id.');
		if (!isCodingProjectInstructionsUpdate(update)) {
			throw new Error('Invalid coding project instructions.');
		}
		return runtime === undefined
			? typedInvokeUnwrap(CodingChannels.saveProjectInstructions, normalizedProjectId, update)
			: typedInvokeUnwrap(
					CodingChannels.saveProjectInstructions,
					normalizedProjectId,
					update,
					runtime
				);
	},
	listSessions: (projectId) => {
		const normalizedProjectId = typeof projectId === 'string' ? projectId.trim() : '';
		if (!normalizedProjectId) throw new Error('Invalid coding project id.');
		return typedInvokeUnwrap(CodingChannels.listSessions, normalizedProjectId);
	},
	getSession: (projectId, sessionId) => {
		const normalizedProjectId = typeof projectId === 'string' ? projectId.trim() : '';
		const normalizedSessionId = typeof sessionId === 'string' ? sessionId.trim() : '';
		if (!normalizedProjectId || !normalizedSessionId) throw new Error('Invalid coding session.');
		return typedInvokeUnwrap(CodingChannels.getSession, normalizedProjectId, normalizedSessionId);
	},
	renameSession: (projectId, sessionId, title) => {
		const normalizedProjectId = typeof projectId === 'string' ? projectId.trim() : '';
		const normalizedSessionId = typeof sessionId === 'string' ? sessionId.trim() : '';
		const normalizedTitle = typeof title === 'string' ? title.trim() : '';
		if (
			!normalizedProjectId ||
			!normalizedSessionId ||
			!normalizedTitle ||
			normalizedTitle.length > 120
		) {
			throw new Error('Invalid coding session title.');
		}
		return typedInvokeUnwrap(
			CodingChannels.renameSession,
			normalizedProjectId,
			normalizedSessionId,
			normalizedTitle
		);
	},
	deleteSession: (projectId, sessionId) => {
		const normalizedProjectId = typeof projectId === 'string' ? projectId.trim() : '';
		const normalizedSessionId = typeof sessionId === 'string' ? sessionId.trim() : '';
		if (!normalizedProjectId || !normalizedSessionId) throw new Error('Invalid coding session.');
		return typedInvokeUnwrap(
			CodingChannels.deleteSession,
			normalizedProjectId,
			normalizedSessionId
		);
	},
	send: (request, onEvent) => coding.start(request, onEvent).result,
	start: (request, onEvent) => {
		if (!isCodingRunRequest(request)) throw new Error('Invalid coding run request.');
		const normalizedRequest = {
			...request,
			projectId: request.projectId.trim(),
			...(request.sessionId ? { sessionId: request.sessionId.trim() } : {}),
			input: request.input.trim(),
		};
		const runId = crypto.randomUUID();
		const unsubscribe = typedOn(CodingChannels.response, (event) => {
			if (event.runId === runId) onEvent?.(event);
		});
		return {
			runId,
			result: typedInvokeUnwrap(CodingChannels.send, normalizedRequest, runId).finally(unsubscribe),
		};
	},
	cancel: (runId) => {
		const normalizedRunId = typeof runId === 'string' ? runId.trim() : '';
		if (!normalizedRunId) throw new Error('Invalid coding run id.');
		return typedInvokeUnwrap(CodingChannels.cancel, normalizedRunId);
	},
	connect: (onEvent, runtime) => {
		const unsubscribe = typedOn(CodingChannels.authEvent, (event) => onEvent?.(event));
		return typedInvokeUnwrap(CodingChannels.connect, runtime).finally(unsubscribe);
	},
	cancelLogin: () => typedInvokeUnwrap(CodingChannels.cancelLogin),
	answerLogin: (answer, provider) => typedInvokeUnwrap(CodingChannels.answerLogin, answer, provider),
	disconnect: (runtime, account) => typedInvokeUnwrap(CodingChannels.disconnect, runtime, account),
	activity: () => typedInvokeUnwrap(CodingChannels.activity),
	onActivityChanged: (listener) => typedOn(CodingChannels.activityChanged, () => listener()),
	respondActivity: (requestId, approved) =>
		typedInvokeUnwrap(CodingChannels.activityRespond, requestId, approved === true),
	stopActivity: (sessionId) => typedInvokeUnwrap(CodingChannels.activityStop, sessionId),
	resumeActivity: (sessionId) => typedInvokeUnwrap(CodingChannels.activityResume, sessionId),
	activityLog: (sessionId) => typedInvokeUnwrap(CodingChannels.activityLog, sessionId),
};

export const coder = coding;
