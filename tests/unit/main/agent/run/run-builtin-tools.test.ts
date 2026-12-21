import { builtinTools } from '../../../../../src/main/agent/runner/run_builtin_tools';
import type { ExecSandbox } from '../../../../../src/main/agent/sandbox';
import { toolCategoryRegistry } from '../../../../../src/main/agent/tools/category';

it('registers built-in tools without app-management tools', () => {
	const ids = builtinTools({} as ExecSandbox).map((tool) => tool.id);

	expect(ids).not.toEqual(expect.arrayContaining(['list_apps', 'open_apps', 'close_apps']));
});

it('assigns every built-in tool a registered category', () => {
	const categories = new Set(Object.keys(toolCategoryRegistry));
	const tools = builtinTools({} as ExecSandbox);

	expect(tools).not.toHaveLength(0);
	for (const tool of tools) expect(categories).toContain(tool.category);
});
