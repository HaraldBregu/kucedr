import { onBeat } from '../../../src/renderer/src/lib/beat';

it('draws everything that waits in one beat, also what is added while it draws', () => {
	jest.useFakeTimers();
	const drawn: string[] = [];
	onBeat(() => {
		drawn.push('a');
		onBeat(() => drawn.push('c'));
	});
	onBeat(() => drawn.push('b'));
	expect(jest.getTimerCount()).toBe(1);
	jest.runOnlyPendingTimers();
	expect(drawn).toEqual(['a', 'b']);
	jest.runOnlyPendingTimers();
	expect(drawn).toEqual(['a', 'b', 'c']);
	jest.useRealTimers();
});
