import type { RuntimeEvent, Tool } from '../types';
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
import { modelTools } from '../tools/model/tools';
import { mediaTool } from '../tools/media/media';
import { applicationTool } from '../tools/application/application';
import { taskTool } from '../tools/tasks/task';
import { fetchWebPageTool } from '../tools/web/fetch_web_page';
import { getSearchWebTools } from '../tools/web/search_web';
import { useWebBrowserTool } from '../tools/web/use_web_browser';
import { useComputerTool } from '../tools/system/use_computer';
import { getComputerUse } from '../../settings_store';
import { botOnlyTools } from '../../bots/tools/tools';

export function builtinTools(
	sandbox: ExecSandbox,
	limits: { ask?: boolean; history?: FileHistory; trace?: (event: RuntimeEvent) => void; bot?: readonly string[] } = {}
): Tool[] {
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
		...modelTools(),
		// A bot has the single-purpose tools picked for it in place of media and application.
		...(limits.bot
			? botOnlyTools(limits.trace).filter((tool) => limits.bot!.includes(tool.id))
			: [mediaTool(limits.trace), applicationTool()]),
		...getKnowledgeTools(),
		profileTool,
		taskTool,
	];
}
