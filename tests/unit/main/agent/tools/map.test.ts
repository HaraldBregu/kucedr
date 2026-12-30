const mockOpen = jest.fn(async (_input: unknown, _signal?: AbortSignal) => 'opened');
const mockSession = jest.fn();
jest.mock('../../../../../src/main/agent/tools/web/browser/run', () => ({ run: (input: unknown, signal?: AbortSignal) => mockOpen(input, signal) }));
jest.mock('../../../../../src/main/channels/session', () => ({ channelSession: (id: string) => mockSession(id) }));

import { executionScope, type ExecutionScope } from '../../../../../src/main/agent/execution/scope';
import { map } from '../../../../../src/main/agent/tools/application/map';

const place = { latitude: 41.9, longitude: -12.5 };
const from = (scope: Partial<ExecutionScope>) => <T>(act: () => T): T =>
	executionScope.run({ ownerId: 'o', source: 'task', sessionId: 'phone', runId: 'r', ...scope }, act);

it('opens the place in the browser pane, with a marker only when asked', async () => {
	await expect(map(place)).resolves.toBe('opened');
	await map({ ...place, zoom: 0, marker: true });
	expect(mockOpen.mock.calls.map(([input]) => input)).toEqual([
		{ action: 'open', url: 'https://www.openstreetmap.org/#map=13/41.9/-12.5' },
		{ action: 'open', url: 'https://www.openstreetmap.org/?mlat=41.9&mlon=-12.5#map=0/41.9/-12.5' },
	]);
});

it('gives the address instead to a user in a chat app', async () => {
	mockSession.mockImplementation((id) => (id === 'phone' ? { id: 'telegram', conversation: '1' } : undefined));
	await expect(from({})(() => map(place))).resolves.toContain('Send them this address: https://www.openstreetmap.org/#map=13/41.9/-12.5');
	expect(mockOpen).not.toHaveBeenCalled();
	await from({ sessionId: 'chat' })(() => map(place));
	await from({ interactive: true })(() => map(place));
	expect(mockOpen).toHaveBeenCalledTimes(2);
});
