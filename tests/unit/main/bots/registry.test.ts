import { botRegistry } from '../../../../src/main/bots/registry';

const ID = '7C9E6679-7425-40DE-944B-E07FC1F90AE7';
const ADDRESS = '0f8fad5b-d9cb-469f-a165-70867728950e';
const { fetch } = globalThis;
const answer = jest.fn();

beforeAll(() => {
	jest.useFakeTimers();
	globalThis.fetch = answer as never;
});
afterAll(() => {
	jest.useRealTimers();
	globalThis.fetch = fetch;
});

it('lists the bots of other people, reads the list at most every five minutes and leaves out what is malformed', async () => {
	answer.mockResolvedValue({
		ok: true,
		json: async () => [
			{ id: ID, name: ' Rex ', address: ADDRESS, url: 'https://evil.example' },
			{ id: 'one', name: 'Mine', address: ADDRESS },
			{ id: ID, name: 'x'.repeat(61), address: ADDRESS },
			{ id: ID, name: 'No address' },
			'text',
		],
	});
	const listed = [{ id: ID.toLowerCase(), name: 'Rex', description: '', address: ADDRESS }];
	expect(await botRegistry()).toEqual(listed);
	expect(await botRegistry()).toEqual(listed);
	expect(answer).toHaveBeenCalledTimes(1);

	jest.advanceTimersByTime(5 * 60_000 + 1);
	answer.mockResolvedValue({ ok: false, status: 503 });
	await expect(botRegistry()).rejects.toThrow('The bot registry could not be read (503).');
	answer.mockResolvedValue({ ok: true, json: async () => ({ bots: [] }) });
	expect(await botRegistry()).toEqual([]);
});
