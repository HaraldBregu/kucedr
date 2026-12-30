import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

jest.mock('electron-store', () => jest.requireActual('../shared/conf'));

type Settings = typeof import('../../../../src/main/settings_store');

const previous = process.env.KUCEDR_E2E_DATA_ROOT;
let data: string;

const write = (name: string, value: unknown): void => {
	const file = path.join(data, name);
	mkdirSync(path.dirname(file), { recursive: true });
	writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value));
};
const saved = (name: string): Record<string, unknown> => JSON.parse(readFileSync(path.join(data, name), 'utf8'));
const start = (): Settings & { phrase: typeof import('../../../../src/main/phrase').phrase } => {
	let app: unknown;
	jest.isolateModules(() => {
		app = { ...jest.requireActual<Settings>('../../../../src/main/settings_store'), ...jest.requireActual<object>('../../../../src/main/phrase') };
	});
	return app as Settings & { phrase: typeof import('../../../../src/main/phrase').phrase };
};

beforeEach(() => {
	data = mkdtempSync(path.join(tmpdir(), 'kucedr-settings-store-'));
	process.env.KUCEDR_E2E_DATA_ROOT = data;
});
afterEach(() => {
	jest.restoreAllMocks();
	if (previous === undefined) delete process.env.KUCEDR_E2E_DATA_ROOT;
	else process.env.KUCEDR_E2E_DATA_ROOT = previous;
	rmSync(data, { recursive: true, force: true });
});

it('starts on the defaults for values of the wrong type or outside the choices', () => {
	write('settings/app.json', {
		trayEnabled: 'no',
		launchCount: '7',
		priceOverrides: [],
		updateChannel: 'nightly',
		chatTextSize: 'giant',
		font: 'Comic Sans',
		iconStroke: 99,
		zoomFactor: 12,
		windowSize: 'toString',
		keepAwake: true,
	});

	const settings = start();

	expect(settings.getTrayEnabled()).toBe(true);
	expect(settings.recordAppLaunch()).toEqual({ launchCount: 1, isFirstLaunch: true });
	expect(settings.getPriceOverride('openai', 'gpt')).toBeNull();
	const fresh = {
		channel: settings.getUpdateChannel(),
		text: settings.getChatTextSize(),
		font: settings.getFont(),
		stroke: settings.getIconStroke(),
		zoom: settings.getZoomFactor(),
		size: settings.getWindowSize(),
		bounds: settings.getWindowBounds(),
	};
	expect(settings.getKeepAwake()).toBe(true);
	rmSync(path.join(data, 'settings'), { recursive: true });
	const clean = start();
	expect(fresh).toEqual({
		channel: clean.getUpdateChannel(),
		text: clean.getChatTextSize(),
		font: clean.getFont(),
		stroke: clean.getIconStroke(),
		zoom: 1,
		size: clean.getWindowSize(),
		bounds: clean.getWindowBounds(),
	});
});

it('starts in English when the saved language is not one of this version', () => {
	write('settings/app.json', { language: 'tlh' });

	const settings = start();

	expect(settings.getLanguage()).toBe('en');
	expect(settings.phrase('backupChooseService')).toBe(
		jest.requireActual('../../../../resources/i18n/en/main.json').mainProcess.backupChooseService
	);
});

it('speaks the language that is saved and the one chosen later', () => {
	const texts = (language: string): string =>
		jest.requireActual(`../../../../resources/i18n/${language}/main.json`).mainProcess.backupChooseService;
	write('settings/app.json', { language: 'it' });
	const settings = start();
	expect(settings.phrase('backupChooseService')).toBe(texts('it'));

	settings.setLanguage('en');

	expect(settings.phrase('backupChooseService')).toBe(texts('en'));
	expect(saved('settings/app.json').language).toBe('en');
});

it('refuses settings outside the choices and keeps the saved ones', () => {
	const settings = start();
	settings.setZoomFactor(1.25);
	const before = saved('settings/app.json');

	expect(() => settings.setZoomFactor(12 as never)).toThrow('zoom');
	expect(() => settings.setFont('Comic Sans' as never)).toThrow('font');
	expect(() => settings.setChatTextSize('giant' as never)).toThrow('text size');
	expect(() => settings.setUpdateChannel('nightly' as never)).toThrow('update channel');
	expect(() => settings.setIconStroke(99)).toThrow('icon stroke');
	expect(() => settings.setNotificationsEnabled('no' as never)).toThrow('notifications');
	expect(() => settings.setAgentMessaging(1 as never)).toThrow('messaging');
	expect(() => settings.setMicrophoneInputId(' ')).toThrow('microphone');
	expect(() => settings.setWorkspaceReader({ theme: 'system', font: 'system', headingFont: 'body', size: 40 })).toThrow(
		'reader'
	);

	expect(saved('settings/app.json')).toEqual(before);
});

it('keeps the price of a model per provider and refuses a wrong one', () => {
	const settings = start();

	const set = settings.setPriceOverride('openai', 'gpt', { input: 1, output: 2 });
	settings.setPriceOverride('anthropic', 'gpt', { input: 3, output: 4 });

	expect(set).toEqual({ input: 1, output: 2, date: expect.stringMatching(/^\d{4}-\d\d-\d\d$/) });
	expect(settings.getPriceOverride('openai', 'gpt')).toEqual(set);
	for (const wrong of [{ input: -1, output: 2 }, { input: 1 }, { input: 1, output: Infinity }, { input: 1, output: 2, tax: 1 }])
		expect(() => settings.setPriceOverride('openai', 'gpt', wrong)).toThrow();
	expect(settings.getPriceOverride('openai', 'gpt')).toEqual(set);

	settings.setPriceOverride('openai', 'gpt', null);
	expect(settings.getPriceOverride('openai', 'gpt')).toBeNull();
	expect(settings.getPriceOverride('anthropic', 'gpt')).toEqual(expect.objectContaining({ input: 3 }));
});

it('stops the scheduled backup while one of its settings is invalid and keeps the valid ones', () => {
	const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
	const folder = path.join(data, 'mine');
	write('storage/settings.json', {
		serviceId: 'backup-s3',
		providerId: 'a00c674a-c8c8-4d01-930f-ad690b3d0123',
		paths: [folder, 'relative/folder'],
		maxFileMb: 20,
		excludePatterns: ['^tmp/', '('],
		syncEnabled: true,
		syncCronExpression: 'every day',
	});

	const settings = start().getStorageSettings();

	expect(settings).toEqual({
		serviceId: 'backup-s3',
		providerId: 'a00c674a-c8c8-4d01-930f-ad690b3d0123',
		paths: [expect.stringMatching(/mine$/)],
		maxFileMb: 20,
		excludePatterns: ['^tmp/'],
		syncEnabled: false,
		syncCronExpression: expect.stringMatching(/^[\d*]+( [\d*]+){4}$/),
	});
	expect(warn).toHaveBeenCalledWith(expect.stringContaining('backup setting is not valid'), expect.anything());
	expect(saved('storage/settings.json')).toEqual(expect.objectContaining({ syncCronExpression: 'every day', syncEnabled: true }));
});

it('leaves the folders that hold keys out of a saved backup', () => {
	const folder = path.join(data, 'mine');
	write('storage/settings.json', {
		paths: [path.join(data, 'settings'), folder, path.join(data, 'storage')],
		syncEnabled: false,
		syncCronExpression: '0 3 * * *',
	});

	expect(start().getStorageSettings().paths).toEqual([expect.stringMatching(/mine$/)]);
});
