import { memoryTool } from '../../../../../src/main/agent/tools/memory/memory';

const memory = {
	search: jest.fn(async () => '2026-12-01 Likes tea\n\n2026-12-02 Lives in Rome\n'),
	remember: jest.fn(async (fact: string) => ({ fact })),
	forget: jest.fn(async () => ({ facts: ['Likes tea'] })),
};
const tool = memoryTool(memory as never, 'chat-1');

it('searches, saves with the chat it came from and tells exactly what it deleted', async () => {
	await expect(tool.run({ action: 'search', query: 'tea rome' })).resolves.toEqual({
		found: ['2026-12-01 Likes tea', '2026-12-02 Lives in Rome'],
	});
	await expect(tool.run({ action: 'remember', fact: 'Likes tea' })).resolves.toEqual({ remembered: 'Likes tea' });
	expect(memory.remember).toHaveBeenCalledWith('Likes tea', 'chat-1');
	await expect(tool.run({ action: 'forget', match: 'tea' })).resolves.toEqual({ forgotten: ['Likes tea'] });
});

it.each([
	[{ action: 'search' }, 'needs query'],
	[{ action: 'remember', match: 'Likes tea' }, 'needs fact'],
	[{ action: 'forget', query: 'tea' }, 'needs match'],
	[{ action: 'forget', match: ' a ' }, ''],
	[{ action: 'remember', fact: '' }, ''],
])('changes nothing for %j', async (input, message) => {
	await expect(tool.run(input)).rejects.toThrow(message);
	for (const method of Object.values(memory)) expect(method).not.toHaveBeenCalled();
});
