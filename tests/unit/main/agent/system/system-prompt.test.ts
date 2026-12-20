import { addClockPrompt } from '../../../../../src/main/agent/system/clock';
import { addBasePrompt } from '../../../../../src/main/agent/system/system_add_base_prompt';
import { addToolsPrompt } from '../../../../../src/main/agent/system/system_add_tools_prompt';
import { buildLoadedSkillPrompt } from '../../../../../src/main/agent/system/system_build_loaded_skill_prompt';
import { buildSystemPrompt } from '../../../../../src/main/agent/system/system_build_prompt';
import type { Config, Tool } from '../../../../../src/main/agent/types';
import { buildWorkspace } from '../../../../../src/main/workspaces/build';

const config: Config = {
	location: '/workspace',
	workspace: buildWorkspace('default', '/', '/workspace'),
};

function tool(name: string, description?: string): Tool {
	return { id: name, category: 'system', name, description } as Tool;
}

describe('addBasePrompt', () => {
	it('opens with the identity, then the profile, then the rules', () => {
		const prompt = addBasePrompt('', '# Profile\n### IDENTITY\nAlfred');
		expect(prompt.indexOf('You are a personal AI assistant.')).toBe(0);
		expect(prompt.indexOf('# Profile')).toBeLessThan(prompt.indexOf('## Rules'));
		expect(prompt).toContain('## Honesty and untrusted content');
		expect(prompt).toContain('## Files');
		expect(prompt).toContain('## Voice');
		expect(prompt).not.toContain('## Current UTC date and time');
		expect(addBasePrompt('')).not.toContain('# Profile');
	});
	it('treats a clear request as authorization and keeps memory to the memory tool', () => {
		const prompt = addBasePrompt('');
		expect(prompt).toContain('A clear request is authorization');
		expect(prompt).toContain("Don't ask again in chat");
		expect(prompt).toContain('"Can you" followed by a concrete action is a request to do it');
		expect(prompt).toContain('Never substitute unrelated files');
		expect(prompt).toContain('Claim an action succeeded only when a tool returned success');
		expect(prompt).toContain('only with the memory tool');
		expect(prompt).not.toContain('—');
	});
	it('appends to any existing prompt', () => {
		expect(addBasePrompt('PRE')).toMatch(/^PRE/);
	});
});

describe('addClockPrompt', () => {
	afterEach(() => jest.useRealTimers());
	it('adds the current UTC time when the prompt is built', () => {
		jest.useFakeTimers().setSystemTime(new Date('2026-10-08T13:45:12.345Z'));
		const prompt = addClockPrompt('');
		expect(prompt).toContain('## Current UTC date and time');
		expect(prompt).toContain('- 2026-10-08T13:45:12.345Z');
		expect(prompt).toContain('in the timezone from the USER profile');
		expect(prompt).toContain('If the USER profile has no timezone, use UTC');
		expect(prompt).not.toContain('Local:');
		expect(prompt).not.toContain('Time zone:');
	});
});

describe('addToolsPrompt', () => {
	it('returns the prompt unchanged when there are no tools', () => {
		expect(addToolsPrompt('base', [])).toBe('base');
	});
	it('lists tools in one flat section', () => {
		const prompt = addToolsPrompt('base', [tool('read', 'Read a file'), tool('write')]);
		expect(prompt).toContain('## Tools\n- `read`: Read a file\n- `write`');
		expect(prompt).not.toContain('###');
	});
	it('lists only the given tools and points to tool_search for them', () => {
		const prompt = addToolsPrompt('base', [tool('read'), tool('tool_search')], [tool('task', 'Manage tasks')]);
		expect(prompt).toContain('available but not loaded');
		expect(prompt).toContain('- `task`: Manage tasks');
		expect(prompt).not.toContain('`read`');
	});
	it('flattens newlines in descriptions', () => {
		const prompt = addToolsPrompt('base', [tool('x', 'line1\nline2')]);
		expect(prompt).toContain('- `x`: line1 line2');
	});
	it('includes loaded native and MCP tools', () => {
		const prompt = addToolsPrompt('base', [
			tool('read', 'Read a file'),
			tool('mcp__notion__notion-search', 'Search Notion'),
		]);
		expect(prompt).toContain('- `read`: Read a file');
		expect(prompt).toContain('- `mcp__notion__*`: notion-search');
	});
	it('adds the tools section when only MCP tools are loaded', () => {
		const prompt = addToolsPrompt('base', [tool('mcp__notion__notion-search')]);
		expect(prompt).toContain('## Tools');
		expect(prompt).toContain('`mcp__notion__*`: notion-search');
	});
});

describe('buildSystemPrompt', () => {
	it('keeps the native tool catalog visible in minimal context', async () => {
		const prompt = await buildSystemPrompt(
			config,
			[tool('read', 'Read a file'), tool('write', 'Write a file')],
			undefined,
			'minimal'
		);

		expect(prompt).toContain('- `read`: Read a file');
		expect(prompt).toContain('- `write`: Write a file');
	});

	it('puts the clock last so everything before it stays the same across builds', async () => {
		const build = () =>
			buildSystemPrompt(config, [tool('read', 'Read a file')], undefined, 'minimal');
		const first = await build();
		const clock = first.lastIndexOf('\n## ');
		expect(first.slice(clock)).toContain('## Current UTC date and time');
		expect((await build()).slice(0, clock)).toBe(first.slice(0, clock));
		expect(await buildSystemPrompt(config, [], 'Custom instructions.')).not.toContain(
			'## Current UTC date and time'
		);
	});
});

describe('buildLoadedSkillPrompt', () => {
	it('renders loaded instructions, root, and resources', () => {
		const prompt = buildLoadedSkillPrompt([
			{
				id: 'writer',
				name: 'Writer',
				canonicalRoot: '/skills/writer',
				instructions: 'Follow this workflow.',
				trust: 'user-controlled',
				hash: 'abc',
				resources: ['references/guide.md'],
			},
		]);

		expect(prompt).toContain('<skill_content');
		expect(prompt).toContain('"canonicalRoot":"/skills/writer"');
		expect(prompt).toContain('- references/guide.md');
		expect(prompt).toContain('Follow this workflow.');
		expect(buildLoadedSkillPrompt([])).toBe('');
	});
});
