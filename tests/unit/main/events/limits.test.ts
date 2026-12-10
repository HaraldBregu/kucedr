import { emit } from '../../../../src/main/events/emit';
import { flushOutput } from '../../../../src/main/events/flush';
import { emitLimited } from '../../../../src/main/events/limited';
import { emitOutput } from '../../../../src/main/events/output';
import { heldOutput, lastEmitted } from '../../../../src/main/events/state';

jest.mock('../../../../src/main/events/emit', () => ({ emit: jest.fn() }));

const mockEmit = jest.mocked(emit);

beforeEach(() => {
	jest.useFakeTimers({ now: 1_000_000 });
	mockEmit.mockClear();
	lastEmitted.clear();
	heldOutput.clear();
});

afterEach(() => jest.useRealTimers());

it('emits one event per type and source every 2 s and reports how many it skipped', () => {
	const payload = { toolName: 'web_search' } as never;
	emitLimited('tool.called', 'chat/1', payload);
	emitLimited('tool.called', 'chat/1', payload);
	emitLimited('tool.called', 'chat/1', payload);
	emitLimited('tool.called', 'chat/2', payload);
	emitLimited('tool.denied', 'chat/1', payload);
	expect(mockEmit).toHaveBeenCalledTimes(3);
	jest.advanceTimersByTime(2_000);
	emitLimited('tool.called', 'chat/1', payload);
	expect(mockEmit).toHaveBeenCalledTimes(4);
	expect(mockEmit).toHaveBeenLastCalledWith('tool.called', 'chat/1', { toolName: 'web_search', skipped: 2 });
	jest.advanceTimersByTime(2_000);
	emitLimited('tool.called', 'chat/1', payload);
	expect(mockEmit).toHaveBeenLastCalledWith('tool.called', 'chat/1', payload);
});

it('folds script output into one event per 2 s with byte and line counts only', () => {
	emitOutput('script/1', 'secret line\n');
	emitOutput('script/1', 'héllo\nworld\n');
	emitOutput('script/2', 'x');
	expect(mockEmit).not.toHaveBeenCalled();
	jest.advanceTimersByTime(2_000);
	expect(mockEmit).toHaveBeenCalledTimes(2);
	expect(mockEmit).toHaveBeenCalledWith('script.output', 'script/1', { bytes: 25, lines: 3 });
	expect(mockEmit).toHaveBeenCalledWith('script.output', 'script/2', { bytes: 1, lines: 0 });
	expect(JSON.stringify(mockEmit.mock.calls)).not.toContain('secret');
	emitOutput('script/1', 'more\n');
	expect(heldOutput.has('script/1')).toBe(true);
});

it('flushes held output early once and ignores a source with nothing held', () => {
	emitOutput('script/1', 'a\nb\n');
	flushOutput('script/1');
	flushOutput('script/1');
	flushOutput('script/none');
	jest.advanceTimersByTime(2_000);
	expect(mockEmit).toHaveBeenCalledTimes(1);
	expect(mockEmit).toHaveBeenCalledWith('script.output', 'script/1', { bytes: 4, lines: 2 });
});
