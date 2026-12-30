import i18next from 'i18next';
import { commandOutput, toolActivityLabel, toolName, toolPartLabel, toolResult, toolSummary } from '../../../src/renderer/src/pages/home/components/tool-label';
import type { AgentToolPart } from '../../../src/renderer/src/pages/home/context';

const { t } = i18next;
const call = (type: string, input: unknown = {}, more: Partial<AgentToolPart> = {}): AgentToolPart => ({ type, toolCallId: 'c', state: 'output-available', input: input as AgentToolPart['input'], ...more });

it.each<[AgentToolPart, string]>([
	[call('read', { path: 'C:\\work\\notes.md' }), 'Read notes.md'],
	[call('read', { path: '/work/notes.md' }), 'Read notes.md'],
	[call('grep', { pattern: 'TODO' }), 'Searched codebase for "TODO"'],
	[call('grep'), 'Searched codebase'],
	[call('list_dir', { path: '/work/src' }), 'Listed src'],
	[call('skill', { action: 'list' }), 'Listed skills'],
	[call('skill', { action: 'load', name: 'tidy' }), "Using skill 'tidy'"],
	[call('skill', { action: 'unload', name: 'tidy' }), "Finished with skill 'tidy'"],
	[call('mcp__files__read_all__now', {}), 'Files · read_all__now'],
	[call('mcp__files', {}), 'Mcp  files'],
	[call('make_coffee', 'not an object'), 'Make coffee'],
	[call('make_coffee', {}, { displayName: 'Coffee machine' }), 'Coffee machine'],
	[call('task', { action: 'create' }), 'toolActivity.task.scheduled'],
	[call('task', { action: 'create' }, { state: 'input-available' }), 'toolActivity.task.scheduling'],
	[call('agent', { action: 'send' }, { state: 'input-streaming' }), 'Sending to agent…'],
	[call('agent', { action: 'send' }), 'Sent to agent'],
	[call('agent', { action: 'dance' }), 'Agent'],
])('says what a call did: %j', (tool, label) => {
	expect(toolPartLabel(tool, t)).toBe(label);
});

describe('work handed to subagents', () => {
	const done = (output: unknown) => toolPartLabel(call('subagent', {}, { output }), t);

	it('tells how many are at work', () => {
		expect(toolPartLabel(call('subagent', { tasks: [{}, {}, {}] }, { state: 'input-available' }), t)).toBe('Delegating 3 tasks…');
		expect(toolPartLabel(call('subagent', { tasks: [{}] }, { state: 'input-available' }), t)).toBe('Delegating task to a subagent…');
	});

	it.each([
		[[{ status: 'completed' }, { status: 'completed' }], '2 subagents completed'],
		[[{ status: 'completed' }, { status: 'failed' }, null], '1/3 subagents completed'],
		[JSON.stringify([{ status: 'failed' }, { status: 'completed' }]), '1/2 subagents completed'],
		[{ status: 'cancelled' }, 'Subagent cancelled'],
		[{ status: 'failed' }, 'Subagent failed'],
		[{ status: 'exhausted' }, 'Subagent budget exhausted'],
		[{ status: 'completed' }, 'Subagent completed'],
	])('does not call unfinished work done: %j', (output, label) => {
		expect(done(output)).toBe(label);
	});
});

it.each([
	['read', 'Reading file…'],
	['patch', 'Writing file…'],
	['bash', 'Running command…'],
	['search_web', 'Searching on web…'],
	['use_web_browser', 'Browsing web…'],
	['subagent', 'Delegating task…'],
	['skill', 'Loading skill…'],
	['mcp__files__read', 'Working…'],
])('says what goes on during %s', (type, label) => {
	expect(toolActivityLabel(call(type), t)).toBe(label);
});

it.each<[AgentToolPart, string, string | undefined]>([
	[call('bash', { command: 'npm test' }), 'Execute command', 'npm test'],
	[call('write', { path: '/work/a/b.txt', content: '' }), 'Write file', 'b.txt'],
	[call('fetch_web_page', { url: 'https://example.com/a?b=c' }), 'Fetch web page', 'example.com/a?b=c'],
	[call('use_web_browser', { action: 'snapshot' }), 'Use web browser', 'snapshot'],
	[call('patch', { input: '*** Begin Patch\n*** Update File: src/deep/main.ts\n@@' }), 'Apply patch', 'main.ts'],
	[call('patch', { input: 'nonsense' }), 'Apply patch', undefined],
	[call('bash', { command: 7 }), 'Execute command', undefined],
	[call('mcp__files__read', { path: '/work/a.txt' }), 'Files · read', undefined],
])('names a call and what it was about: %j', (tool, name, summary) => {
	expect(toolName(tool, t)).toBe(name);
	expect(toolSummary(tool)).toBe(summary);
});

describe('what came out of a call', () => {
	it('is a failure for a command that ended with one, live and read back from disk', () => {
		const output = { exitCode: 2, output: 'No such file' };
		for (const given of [{ output }, { outputText: JSON.stringify(output) }]) {
			expect(toolResult(call('bash', {}, given), t)).toEqual({ text: 'Exit 2', failed: true });
			expect(commandOutput(call('bash', {}, given))).toBe('No such file');
		}
		expect(toolResult(call('bash', {}, { output: { exitCode: 0, output: 'one\ntwo\n' } }), t)).toEqual({ text: '2 lines' });
		expect(toolResult(call('bash', {}, { output: { exitCode: 0, output: '' } }), t)).toEqual({ text: '0 lines' });
	});

	it('is the lines an edit put in and took out, over all its places', () => {
		expect(toolResult(call('edit', { oldText: 'a\nb', newText: 'c' }), t)).toEqual({ added: 1, removed: 2 });
		expect(toolResult(call('edit', { edits: [{ oldText: 'a', newText: 'b\nc' }, { oldText: 'd', newText: '' }, null] }), t)).toEqual({ added: 2, removed: 2 });
		expect(toolResult(call('write', { content: 'a\nb\nc' }), t)).toEqual({ added: 3 });
	});

	it('is a number of results or lines', () => {
		expect(toolResult(call('search_web', {}, { output: { results: [1, 2] } }), t)).toEqual({ text: '2 results' });
		expect(toolResult(call('read', {}, { output: 'a\nb' }), t)).toEqual({ text: '2 lines' });
		expect(toolResult(call('task', { action: 'create' }), t)).toEqual({ text: 'Scheduled' });
		expect(toolResult(call('memory', { action: 'remember' }), t)).toEqual({ text: 'Saved' });
		expect(toolResult(call('memory', { action: 'search' }), t)).toBeUndefined();
	});

	it.each(['input-streaming', 'input-available', 'output-error'] as const)('is nothing for a call that is %s', (state) => {
		expect(toolResult(call('write', { content: 'a' }, { state }), t)).toBeUndefined();
	});

	it('is a number of lines for a JSON file too', () => {
		expect(toolResult(call('read', { path: 'package.json' }, { output: '{\n  "name": "x"\n}' }), t)).toEqual({ text: '3 lines' });
	});
});
