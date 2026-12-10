import type { Tool } from '../types';
import type { ExecSandbox } from '../sandbox';
import { completeBootstrapTool } from '../tools/assistant/complete_bootstrap';
import { profileTool } from '../tools/assistant/profile';
import { applyPatchTool } from '../tools/core/patch';
import { editTool } from '../tools/core/edit';
import { execTool } from '../tools/core/bash';
import { processTool } from '../tools/core/process';
import { readTool } from '../tools/core/read';
import { requestUserInputTool } from '../tools/system/ask';
import { writeTool } from '../tools/core/write';
import { getKnowledgeTools } from '../tools/knowledge';
import { scriptTool } from '../tools/plugin/scripts';
import { pluginScripts } from '../../plugins';
import { modelTools } from '../tools/model/tools';
import { createImageTool } from '../tools/media/create_image';
import { createSoundTool } from '../tools/media/create_sound';
import { createVideoTool } from '../tools/media/create_video';
import { recordTool } from '../tools/system/record';
import { taskTool } from '../tools/tasks/task';
import { planTool } from '../tools/plan/plan';
import { fetchWebPageTool } from '../tools/web/fetch_web_page';
import { getSearchWebTools } from '../tools/web/search_web';
import { useWebBrowserTool } from '../tools/web/use_web_browser';
import { useComputerTool } from '../tools/system/use_computer';
import { caseCapturesTool } from '../tools/knowledge/case_captures';
import { scanLinkTool, screenEntityTool } from '../tools/knowledge/case_services';
import { getAgentMessaging, getComputerUse } from '../../settings_store';
import { messagesTool } from '../tools/messaging/messages';
import { workspaceScope } from '../../workspaces/scope';
import { caseServices } from '../../case/services';

export function builtinTools(sandbox: ExecSandbox, limits: { ask?: boolean } = {}): Tool[] {
	const workspace = workspaceScope.getStore();
	const services = workspace?.case ? caseServices(workspace) : null;
	return [
		readTool,
		...(limits.ask === false ? [] : [requestUserInputTool]),
		writeTool,
		editTool,
		applyPatchTool,
		execTool(sandbox),
		processTool,
		...getSearchWebTools(),
		fetchWebPageTool,
		useWebBrowserTool,
		...(getComputerUse() ? [useComputerTool] : []),
		...(getAgentMessaging() ? [messagesTool] : []),
		...(workspace?.case ? [caseCapturesTool] : []),
		...(services?.screening ? [screenEntityTool] : []),
		...(services?.scanning ? [scanLinkTool] : []),
		...modelTools(),
		createImageTool(),
		createVideoTool(),
		createSoundTool(),
		...(pluginScripts().length > 0 ? [scriptTool] : []),
		recordTool,
		...getKnowledgeTools(),
		profileTool,
		taskTool,
		planTool,
		completeBootstrapTool,
	];
}
