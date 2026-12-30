const getSchedule = jest.fn();
const update = jest.fn();

jest.mock('../../../../../src/main/tasks/tasks_get_schedule', () => ({ getSchedule }));
jest.mock('../../../../../src/main/tasks/tasks_update', () => ({ update }));

import { deniedTools } from '../../../../../src/main/tasks/tasks_denied';
import { updateSchedule } from '../../../../../src/main/tasks/tasks_update_schedule';
import { TASKS_BUILTIN_TOOL_IDS } from '../../../../../src/shared/agent_tools';

beforeEach(() => {
	getSchedule.mockReset().mockReturnValue({ id: 'schedule-1', pending: true, prompt: 'check status' });
	update.mockReset().mockImplementation((_id, patch) => ({ id: 'schedule-1', pending: true, ...patch }));
});

it('lets the trusted settings surface save a normalized narrow allowlist', () => {
	updateSchedule('schedule-1', {
		toolsAllow: [' web_fetch ', 'knowledge_query', 'web_fetch'],
		skills: [' writer ', '', 'writer'],
		mcp: ['mcp__mail__send', ' mcp__mail__send '],
	});

	expect(update).toHaveBeenCalledWith('schedule-1', {
		updatedAt: expect.any(String),
		toolsAllow: ['web_fetch', 'knowledge_query'],
		skills: ['writer'],
		mcp: ['mcp__mail__send'],
	});
});

it.each([
	[{ toolsAllow: ['../exec'] }, 'Schedule tool allowlist is invalid.'],
	[{ toolsAllow: Array.from({ length: 33 }, (_, index) => `tool_${index}`) }, 'Schedule tool allowlist is invalid.'],
	[{ skills: ['x'.repeat(201)] }, 'Schedule skills are invalid.'],
	[{ mcp: Array.from({ length: 501 }, (_, index) => `mcp__server__${index}`) }, 'Schedule MCP tools are invalid.'],
])('rejects invalid names and too many of them', (request, message) => {
	expect(() => updateSchedule('schedule-1', request)).toThrow(message);
	expect(update).not.toHaveBeenCalled();
});

describe('deniedTools', () => {
	it('denies every built-in tool that was not picked and leaves the skill tool to the picked skills', () => {
		const denied = deniedTools({ toolsAllow: ['read', 'skill'], skills: [] });
		expect(denied).toEqual([...TASKS_BUILTIN_TOOL_IDS].filter((id) => id !== 'read'));
		expect(denied).toContain('bash');
		expect(deniedTools({ toolsAllow: ['read'], skills: ['writer'] })).not.toContain('skill');
	});

	it('keeps the skill switch of a task saved before skills could be picked', () => {
		expect(deniedTools({ toolsAllow: ['read', 'skill'] })).not.toContain('skill');
		expect(deniedTools({ toolsAllow: ['read'] })).toContain('skill');
		expect(deniedTools({})).toEqual([]);
	});
});
