import type { Tool } from '../types';
import type { ExecSandbox } from '../sandbox';
import type { FileHistory } from '../history/types';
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
import { mediaTool } from '../tools/media/media';
import { recordTool } from '../tools/system/record';
import { taskTool } from '../tools/tasks/task';
import { fetchWebPageTool } from '../tools/web/fetch_web_page';
import { getSearchWebTools } from '../tools/web/search_web';
import { useWebBrowserTool } from '../tools/web/use_web_browser';
import { useComputerTool } from '../tools/system/use_computer';
import { getAgentMessaging, getComputerUse } from '../../settings_store';
import { messagesTool } from '../tools/messaging/messages';

export function builtinTools(sandbox: ExecSandbox, limits: { ask?: boolean; history?: FileHistory } = {}): Tool[] {
	return [
		readTool,
		...(limits.ask === false ? [] : [requestUserInputTool]),
		writeTool,
		editTool(limits.history),
		applyPatchTool,
		execTool(sandbox),
		processTool,
		...getSearchWebTools(),
		fetchWebPageTool,
		useWebBrowserTool,
		...(getComputerUse() ? [useComputerTool] : []),
		...(getAgentMessaging() ? [messagesTool] : []),
		...modelTools(),
		mediaTool(),
		...(pluginScripts().length > 0 ? [scriptTool] : []),
		recordTool,
		...getKnowledgeTools(),
		profileTool,
		taskTool,
	];
}
