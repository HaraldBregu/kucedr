import type { BotRun } from '../../../../src/shared/bot';
import { withNeeds } from '../../../../src/shared/bot_needs';
import { taskPaused } from '../../../../src/shared/bot_paused';
import { botSkills } from '../../../../src/shared/bot_skills';
import { BOT_DEFAULT_TOOLS, BOT_TOOL_IDS, botTools } from '../../../../src/shared/bot_tools';
import { chatHarness } from '../../../../src/shared/harness';

describe('the tools of a bot', () => {
	it('are the ones listed, and none that no bot can have', () => {
		expect(botTools({ tools: ['read', 'bot_list', 'root', 'memory'] })).toEqual(['read', 'bot_list', 'bot_show', 'bot_send', 'bot_answer', 'bot_status', 'bot_stop']);
		expect(botTools({ tools: [] })).toEqual(['bot_list', 'bot_show', 'bot_send', 'bot_answer', 'bot_status', 'bot_stop']);
	});

	it('are files, commands, bots and terminals when nobody picked any, and nothing that costs or reaches outside', () => {
		const tools = botTools({});
		expect(tools).toEqual([...BOT_DEFAULT_TOOLS]);
		expect(tools).toEqual(expect.arrayContaining(['read', 'write', 'bash', 'bot_send', 'terminal_open']));
		expect(tools.filter((id) => /^(web|media|application|search|fetch)/u.test(id))).toEqual([]);
	});

	it('that name a whole tool are all its functions', () => {
		const tools = botTools({ tools: ['bot'] });
		expect(tools).toEqual(BOT_TOOL_IDS.filter((id) => id.startsWith('bot_')));
		expect(tools.length).toBeGreaterThan(3);
	});

	it('of a bot saved before they were listed are all but the ones switched off', () => {
		const tools = botTools({ toolsOff: ['bash', 'use_web_browser'] });
		expect(tools).toContain('read');
		expect(tools).not.toContain('bash');
		expect(tools.filter((id) => id.startsWith('web_browser_'))).toEqual([]);
		expect(tools.filter((id) => id.startsWith('terminal_') || id.startsWith('channel_'))).toEqual([]);
		expect(botTools({ toolsOff: ['bash'], tools: ['terminal'] })).toContain('terminal_open');
	});

	it('bring along the ones they are no use without', () => {
		expect(withNeeds(['bash', 'read'])).toEqual(['bash', 'process_poll', 'read']);
		expect(withNeeds(['script_run'])).toEqual(['script_run', 'script_list', 'script_load']);
		expect(withNeeds(['web_browser_click', 'web_browser_type'])).toEqual(['web_browser_click', 'web_browser_snapshot', 'web_browser_type']);
	});
});

it('gives a bot every skill, the picked ones, or none when the skill tool was off', () => {
	expect(botSkills({})).toBeUndefined();
	expect(botSkills({ skills: ['a'], toolsOff: ['skill'] })).toEqual(['a']);
	expect(botSkills({ toolsOff: ['skill'] })).toEqual([]);
});

it('stops a task from starting by itself after its last three runs failed', () => {
	const run = (task: string, error?: string): BotRun => ({ at: '', session: '', task, trigger: 'schedule', durationMs: 0, ...(error ? { error } : {}) });
	const failed = [run('a', 'x'), run('b'), run('a', 'x'), run('a', 'x')];
	expect(taskPaused(failed, 'a')).toBe(true);
	expect(taskPaused(failed.slice(0, 3), 'a')).toBe(false);
	expect(taskPaused([run('a'), ...failed], 'a')).toBe(false);
	expect(taskPaused([run('a', 'x'), run('a', 'x'), run('a'), run('a', 'x')], 'a')).toBe(false);
	expect(taskPaused(undefined, 'a')).toBe(false);
});

describe('the coding agent picked for a chat', () => {
	it('keeps only what it knows and what is valid', () => {
		expect(
			chatHarness({ id: ' claude ', modelId: ' opus ', effort: 'high', toolMode: 'auto', plan: true, fast: true, ultra: true, worktree: true, retries: 5, env: { PATH: '/tmp' }, terminal: true })
		).toEqual({ id: 'claude', modelId: 'opus', effort: 'high', toolMode: 'auto', plan: true, fast: true, ultra: true, worktree: true, retries: 5 });
		expect(chatHarness({ id: 'claude', modelId: '', effort: 'extreme', toolMode: 'yolo', plan: 'yes', fast: 1, retries: 51 })).toEqual({ id: 'claude' });
	});

	it('is none without an id', () => {
		for (const value of [undefined, null, 'claude', {}, { id: ' ' }, { id: 7 }]) expect(chatHarness(value)).toBeUndefined();
	});
});
