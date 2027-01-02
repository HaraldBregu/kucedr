import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const data = mkdtempSync(path.join(tmpdir(), 'kucedr-logger-'));
process.env.KUCEDR_E2E_DATA_ROOT = data;
jest.mock('electron-store', () => jest.requireActual('./conf'));

import { app } from 'electron';
import { setModelProvidersState } from '../../../../src/main/providers/providers_store';
import { LoggerService } from '../../../../src/main/shared/logger';

const folder = path.join(data, 'logs');
const secret = 'sk-live-0123456789abcdef';
const day = (date: string): string => readFileSync(path.join(folder, `${date}.log`), 'utf8');
const open: LoggerService[] = [];
const logger = (options = {}): LoggerService => {
	const made = new LoggerService(null, { consoleOutput: false, ...options });
	open.push(made);
	return made;
};

beforeEach(() => {
	jest.spyOn(console, 'debug').mockImplementation(() => undefined);
	rmSync(folder, { recursive: true, force: true });
	jest.useFakeTimers({ now: new Date('2026-12-29T23:59:50Z') });
});
afterEach(() => {
	open.splice(0).forEach((made) => made.destroy());
	jest.useRealTimers();
	jest.restoreAllMocks();
	Object.assign(app, { isPackaged: false });
});
afterAll(() => rmSync(data, { recursive: true, force: true }));

it('writes no saved key to the log, not even inside an address or a value', () => {
	setModelProvidersState([{ id: 'openai', name: 'OpenAI', apiKey: secret, baseUrl: '' }]);
	const log = logger();
	log.warn('Agent', `Refused ${secret}`, { url: `https://api.test/?key=${encodeURIComponent(secret)}`, error: secret });
	log.error('Agent', 'Failed', new Error(`Bad key ${secret}`));
	log.flush();

	expect(day('2026-12-29')).toContain('Refused ****');
	expect(day('2026-12-29')).toContain('Failed Bad key ****');
	expect(day('2026-12-29')).not.toContain(secret);
	expect(JSON.stringify(log.getRecentLogs())).not.toContain(secret);
});

it('writes every five seconds, when it has much to write and when the app quits', () => {
	const log = logger({ maxBufferSize: 4 });
	log.info('A', 'one');
	expect(existsSync(path.join(folder, '2026-12-29.log'))).toBe(false);
	jest.advanceTimersByTime(5_000);
	expect(day('2026-12-29')).toContain('[INFO ] [A] one\n');

	['two', 'three', 'four', 'five'].forEach((text) => log.info('A', text));
	expect(day('2026-12-29')).toContain('five');

	log.info('A', 'last');
	log.destroy();
	expect(day('2026-12-29')).toContain('last');
});

it('starts a new file at midnight and keeps the lines of the day before in theirs', () => {
	const log = logger();
	log.info('A', 'before');
	jest.setSystemTime(new Date('2026-12-30T00:00:01Z'));
	log.info('A', 'after');
	log.flush();

	expect(day('2026-12-29')).toContain('before');
	expect(day('2026-12-29')).not.toContain('after');
	expect(day('2026-12-30')).toContain('after');
});

it('removes logs older than a month and nothing else', () => {
	mkdirSync(path.join(folder, 'runs'), { recursive: true });
	const old = new Date('2026-11-20T00:00:00Z');
	for (const name of ['2026-11-20.log', 'notes.txt', '2026-12-28.log']) writeFileSync(path.join(folder, name), 'x');
	for (const name of ['2026-11-20.log', 'notes.txt']) utimesSync(path.join(folder, name), old, old);
	utimesSync(path.join(folder, '2026-12-28.log'), new Date('2026-12-28T00:00:00Z'), new Date('2026-12-28T00:00:00Z'));

	logger();

	expect(readdirSync(folder).sort()).toEqual(['2026-12-28.log', 'notes.txt', 'runs']);
});

it('leaves details for developers out of the log of the installed app', () => {
	Object.assign(app, { isPackaged: true });
	const log = logger();
	log.debug('A', 'detail');
	log.info('A', 'news');

	expect(log.getRecentLogs().map(({ message }) => message)).toEqual([expect.stringContaining('Logger initialized'), 'news']);
});

it('survives a value it cannot write down and a folder it cannot open', () => {
	const loop: Record<string, unknown> = {};
	loop.self = loop;
	const log = logger();
	log.info('A', 'loop', loop);
	expect(log.getRecentLogs(1)[0].message).toBe('loop [Unserializable data]');

	jest.spyOn(console, 'error').mockImplementation(() => undefined);
	jest.spyOn(console, 'log').mockImplementation(() => undefined);
	log.destroy();
	rmSync(folder, { recursive: true, force: true });
	writeFileSync(folder, 'a file in its place');
	expect(() => logger().info('A', 'still running')).not.toThrow();
});
