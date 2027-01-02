import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import StoragePage from '../../../src/renderer/src/pages/settings/pages/cloud/Page';
import type { StorageOperationStatus } from '../../../src/shared/storage_types';

jest.mock('react-i18next', () => {
	const translations: Record<string, string> = {
		'common.signIn': 'Sign in',
		'common.tryAgain': 'Try Again',
		'common.moreOptions': 'More options',
		'settings.tabs.storage': 'Storage',
		'settings.overview.descriptions.storage': 'Back up files to your storage provider',
		'settings.storage.description': 'Choose folders to back up securely.',
		'settings.storage.service.title': 'Storage service',
		'settings.storage.cancel': 'Cancel',
		'settings.storage.sync.title': 'Backups',
		'settings.storage.sync.description': 'Back up selected folders on a schedule',
		'settings.storage.sync.addFolders': 'Add folders',
		'settings.storage.sync.empty': 'Add folders to start uploading.',
		'settings.storage.sync.folder': 'Selected folder',
		'settings.storage.sync.removeFolder': 'Remove folder',
		'settings.storage.syncSaved': 'Schedule saved',
		'settings.storage.autoSync.interval': 'Upload interval',
		'settings.storage.autoSync.sectionTitle': 'Automation',
		'settings.storage.autoSync.sectionDescription':
			'Configure when backups run automatically and customize the schedule with cron.',
		'settings.storage.autoSync.description': 'Run on schedule',
		'settings.storage.autoSync.off': 'Off',
		'settings.storage.autoSync.custom': 'Custom schedule',
		'settings.storage.autoSync.every1d': 'Every day',
		'settings.storage.autoSync.cronExpression': 'Cron expression',
		'settings.storage.autoSync.cronDescription': 'Five-field cron expression',
		'settings.storage.folders.agent': 'Agent',
		'settings.storage.backup': 'Upload',
		'settings.storage.restore': 'Download',
		'settings.storage.restoreDialog.title': 'Download from storage?',
		'settings.storage.restoreDialog.description': 'Matching local files will be overwritten.',
		'settings.storage.restoreDialog.confirm': 'Download files',
		'settings.storage.operation.backup.running': 'Upload is running in the background…',
		'settings.storage.operation.backup.succeeded': 'Upload completed',
		'settings.storage.operation.backup.partial': 'Uploaded files; some failed',
		'settings.storage.errors.load': 'Could not load storage settings.',
		'settings.storage.errors.pickFolders': 'Could not select folders.',
		'settings.storage.errors.saveSync': 'Could not save the storage backup schedule.',
		'settings.storage.errors.push': 'Could not back up files.',
		'settings.storage.errors.pull': 'Could not restore files.',
	};
	const t = (key: string): string => translations[key] ?? key;
	return { useTranslation: () => ({ t }) };
});

const storageApi = {
	listProviders: jest.fn(),
	getSettings: jest.fn(),
	saveSettings: jest.fn(),
	syncFolders: jest.fn(),
	pickFolders: jest.fn(),
	sharedRoots: jest.fn(),
	adoptRoot: jest.fn(),
	getOperationStatus: jest.fn(),
	onOperationStatusChanged: jest.fn(),
	backup: jest.fn(),
	restore: jest.fn(),
	getNextRun: jest.fn(),
};
const scriptsApi = { list: jest.fn() };

let operationListener: ((status: StorageOperationStatus) => void) | undefined;
const unsubscribeOperationStatus = jest.fn();
const settings = {
	serviceId: 'backup-s3',
	providerId: 'primary',
	paths: [] as string[],
	syncEnabled: false,
	syncCronExpression: '0 3 * * *',
};

beforeEach(() => {
	jest.clearAllMocks();
	operationListener = undefined;
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	Object.defineProperty(window, 'storage', { configurable: true, value: storageApi });
	Object.defineProperty(window, 'app', {
		configurable: true,
		value: { getVault: jest.fn().mockResolvedValue({ enabled: false, available: true }) },
	});
	Object.defineProperty(window, 'scripts', { configurable: true, value: scriptsApi });
	scriptsApi.list.mockResolvedValue([{ name: 'backup-s3', title: 'S3 backup', type: 'STORAGE' }]);
	storageApi.getNextRun.mockResolvedValue(undefined);
	storageApi.listProviders.mockResolvedValue([
		{
			id: 'primary',
			name: 'Production files',
			bucket: 'files',
			region: 'us-east-1',
			endpoint: '',
			accessKeyId: 'test-access',
			hasSecretAccessKey: true,
			forcePathStyle: false,
		},
		{
			id: 'archive',
			name: 'Archive',
			bucket: 'archive',
			region: 'eu-west-1',
			endpoint: '',
			accessKeyId: 'test-archive-access',
			hasSecretAccessKey: true,
			forcePathStyle: false,
		},
	]);
	storageApi.getSettings.mockResolvedValue(settings);
	storageApi.saveSettings.mockImplementation(async (value) => value);
	storageApi.sharedRoots.mockResolvedValue([]);
	storageApi.syncFolders.mockResolvedValue([]);
	storageApi.pickFolders.mockResolvedValue([]);
	storageApi.getOperationStatus.mockResolvedValue(undefined);
	storageApi.onOperationStatusChanged.mockImplementation((listener) => {
		operationListener = listener;
		return unsubscribeOperationStatus;
	});
	storageApi.backup.mockResolvedValue({
		operationId: 'backup-1',
		operation: 'backup',
		trigger: 'manual',
		state: 'running',
		startedAt: '2026-08-20T10:00:00.000Z',
		transferred: 0,
		skipped: 0,
		failed: 0,
		revision: 1,
	});
	storageApi.restore.mockResolvedValue({
		operationId: 'restore-1',
		operation: 'restore',
		trigger: 'manual',
		state: 'running',
		startedAt: '2026-08-20T10:00:00.000Z',
		transferred: 0,
		skipped: 0,
		failed: 0,
		revision: 3,
	});
});

it('saves user-selected folders and a custom schedule with the selected storage service', async () => {
	const user = userEvent.setup();
	storageApi.pickFolders.mockResolvedValue(['/data/agent', '/data/projects']);
	render(
		<MemoryRouter>
			<StoragePage />
		</MemoryRouter>
	);

	await user.click(await screen.findByRole('button', { name: 'Add folders' }));
	await user.click(screen.getByRole('combobox', { name: 'Upload interval' }));
	await user.click(await screen.findByRole('option', { name: 'Every day' }));
	expect(screen.queryByLabelText('Cron expression')).not.toBeInTheDocument();
	await user.click(screen.getByRole('combobox', { name: 'Upload interval' }));
	await user.click(await screen.findByRole('option', { name: 'Custom schedule' }));
	await user.clear(screen.getByLabelText('Cron expression'));
	await user.type(screen.getByLabelText('Cron expression'), '0 4 * * *');
	await user.tab();

	await waitFor(() =>
		expect(storageApi.saveSettings).toHaveBeenLastCalledWith({
			serviceId: 'backup-s3',
			providerId: 'primary',
			paths: ['/data/agent', '/data/projects'],
			syncEnabled: true,
			syncCronExpression: '0 4 * * *',
		})
	);
});

it('lets users add and remove folders before selecting a provider', async () => {
	const user = userEvent.setup();
	storageApi.getSettings.mockResolvedValue({ ...settings, providerId: undefined });
	storageApi.pickFolders.mockResolvedValue(['/data/projects', '/data/photos']);
	render(
		<MemoryRouter>
			<StoragePage />
		</MemoryRouter>
	);

	expect(
		await screen.findByText('Add folders to start uploading.')
	).toBeInTheDocument();
	await user.click(screen.getByRole('button', { name: 'Add folders' }));
	expect(await screen.findByText('/data/projects')).toBeInTheDocument();
	expect(screen.getByText('/data/photos')).toBeInTheDocument();
	await waitFor(() =>
		expect(storageApi.saveSettings).toHaveBeenCalledWith({
			...settings,
			providerId: undefined,
			paths: ['/data/projects', '/data/photos'],
		})
	);
	await user.click(screen.getAllByRole('button', { name: 'Remove folder' })[0]);
	await waitFor(() =>
		expect(storageApi.saveSettings).toHaveBeenLastCalledWith({
			...settings,
			providerId: undefined,
			paths: ['/data/photos'],
		})
	);
	expect(screen.queryByText('/data/projects')).not.toBeInTheDocument();
});

it('backs up directly and confirms before restoring matching local files', async () => {
	const user = userEvent.setup();
	storageApi.getSettings.mockResolvedValue({ ...settings, paths: ['/data/agent'] });
	render(
		<MemoryRouter>
			<StoragePage />
		</MemoryRouter>
	);

	await user.click(await screen.findByRole('button', { name: 'Upload' }));
	await waitFor(() => expect(storageApi.backup).toHaveBeenCalledWith());
	act(() => {
		operationListener?.({
			operationId: 'backup-1',
			operation: 'backup',
			trigger: 'manual',
			state: 'succeeded',
			startedAt: '2026-08-20T10:00:00.000Z',
			finishedAt: '2026-08-20T10:01:00.000Z',
			transferred: 1,
			skipped: 0,
			failed: 0,
			revision: 2,
		});
	});

	await user.click(screen.getByRole('button', { name: 'Download' }));
	expect(screen.getByRole('dialog')).toHaveTextContent('Matching local files will be overwritten.');
	expect(screen.getByRole('dialog').querySelector('[role="combobox"]')).toBeNull();
	expect(screen.queryByRole('switch')).not.toBeInTheDocument();
	await user.click(screen.getByRole('button', { name: 'Download files' }));
	await waitFor(() => expect(storageApi.restore).toHaveBeenCalledWith());
});

it('rehydrates a running backup after the page remounts', async () => {
	storageApi.getSettings.mockResolvedValue({ ...settings, paths: ['/data/agent'] });
	storageApi.getOperationStatus.mockResolvedValue({
		operationId: 'backup-1',
		operation: 'backup',
		trigger: 'manual',
		state: 'running',
		startedAt: '2026-08-20T10:00:00.000Z',
		transferred: 0,
		skipped: 0,
		failed: 0,
		revision: 1,
	});

	const unsubscribeCount = unsubscribeOperationStatus.mock.calls.length;
	const first = render(
		<MemoryRouter>
			<StoragePage />
		</MemoryRouter>
	);
	expect(await screen.findByText('Upload is running in the background…')).toBeInTheDocument();
	expect(screen.getByRole('combobox', { name: 'Storage service' })).toBeDisabled();
	first.unmount();
	expect(unsubscribeOperationStatus).toHaveBeenCalledTimes(unsubscribeCount + 1);
});

it('keeps a newer completion event when the initial snapshot resolves late', async () => {
	let resolveStatus: ((status: StorageOperationStatus | undefined) => void) | undefined;
	storageApi.getSettings.mockResolvedValue({ ...settings, paths: ['/data/agent'] });
	storageApi.getOperationStatus.mockReturnValue(
		new Promise((resolve) => {
			resolveStatus = resolve;
		})
	);
	render(
		<MemoryRouter>
			<StoragePage />
		</MemoryRouter>
	);
	await waitFor(() => expect(storageApi.onOperationStatusChanged).toHaveBeenCalled());
	act(() => {
		operationListener?.({
			operationId: 'backup-1',
			operation: 'backup',
			trigger: 'manual',
			state: 'succeeded',
			startedAt: '2026-08-20T10:00:00.000Z',
			finishedAt: '2026-08-20T10:01:00.000Z',
			transferred: 2,
			skipped: 0,
			failed: 0,
			revision: 2,
		});
	});
	await act(async () => {
		resolveStatus?.({
			operationId: 'backup-1',
			operation: 'backup',
			trigger: 'manual',
			state: 'running',
			startedAt: '2026-08-20T10:00:00.000Z',
			transferred: 0,
			skipped: 0,
			failed: 0,
			revision: 1,
		});
	});

	expect(await screen.findByText('Upload completed')).toBeInTheDocument();
	expect(screen.getByRole('button', { name: 'Add folders' })).toBeEnabled();
});

it('preserves selected folders when an auxiliary load fails', async () => {
	storageApi.getSettings.mockResolvedValue({ ...settings, paths: ['/data/agent'] });
	storageApi.listProviders.mockRejectedValue(new Error('provider discovery failed'));
	render(
		<MemoryRouter>
			<StoragePage />
		</MemoryRouter>
	);

	expect(await screen.findByText('/data/agent')).toBeInTheDocument();
	expect(screen.getByRole('alert')).toHaveTextContent('Could not load storage settings.');
	expect(screen.getByRole('button', { name: 'Add folders' })).toBeEnabled();
});

it('shows a retry without editable defaults when settings cannot be loaded', async () => {
	storageApi.getSettings.mockRejectedValue(new Error('settings unavailable'));
	const { container } = render(
		<MemoryRouter>
			<StoragePage />
		</MemoryRouter>
	);

	expect(await screen.findByRole('alert')).toHaveTextContent('Could not load storage settings.');
	expect(screen.getByRole('button', { name: 'Try Again' })).toBeEnabled();
	expect(screen.queryByRole('button', { name: 'Upload' })).not.toBeInTheDocument();
	expect(container.querySelector('[aria-busy="true"]')).not.toBeInTheDocument();
});

it.each([undefined, 'deleted'])(
	'disables backup until an available provider is selected (%s)',
	async (providerId) => {
		storageApi.getSettings.mockResolvedValue({ ...settings, providerId, paths: ['/data/agent'] });
		render(
			<MemoryRouter>
				<StoragePage />
			</MemoryRouter>
		);
		expect(await screen.findByRole('button', { name: 'Upload' })).toBeDisabled();
		expect(screen.getByRole('button', { name: 'Download' })).toBeDisabled();
		expect(screen.queryByRole('menuitem', { name: 'Save schedule' })).not.toBeInTheDocument();
		expect(screen.queryByRole('menuitem', { name: 'Cancel' })).not.toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Add folders' })).toBeEnabled();
		expect(screen.getByRole('button', { name: 'Add folders' })).toBeEnabled();
		expect(screen.getByRole('combobox', { name: 'Storage service' })).toBeEnabled();
		expect(screen.queryByRole('link', { name: 'Manage storage' })).not.toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Sign in' })).not.toBeInTheDocument();
	}
);

it('keeps a newer completion event when the backup command resolves late', async () => {
	const user = userEvent.setup();
	let resolveBackup: ((status: StorageOperationStatus) => void) | undefined;
	storageApi.getSettings.mockResolvedValue({ ...settings, paths: ['/data/agent'] });
	storageApi.backup.mockReturnValue(
		new Promise((resolve) => {
			resolveBackup = resolve;
		})
	);
	render(
		<MemoryRouter>
			<StoragePage />
		</MemoryRouter>
	);

	await user.click(await screen.findByRole('button', { name: 'Upload' }));
	await waitFor(() => expect(storageApi.backup).toHaveBeenCalledWith());
	act(() => {
		operationListener?.({
			operationId: 'backup-1',
			operation: 'backup',
			trigger: 'manual',
			state: 'succeeded',
			startedAt: '2026-08-20T10:00:00.000Z',
			finishedAt: '2026-08-20T10:01:00.000Z',
			transferred: 2,
			skipped: 0,
			failed: 0,
			revision: 2,
		});
	});
	await act(async () => {
		resolveBackup?.({
			operationId: 'backup-1',
			operation: 'backup',
			trigger: 'manual',
			state: 'running',
			startedAt: '2026-08-20T10:00:00.000Z',
			transferred: 0,
			skipped: 0,
			failed: 0,
			revision: 1,
		});
	});

	expect(await screen.findByText('Upload completed')).toBeInTheDocument();
	expect(screen.getByRole('button', { name: 'Add folders' })).toBeEnabled();
});

it('announces partial backups as warnings', async () => {
	storageApi.getSettings.mockResolvedValue({ ...settings, paths: ['/data/agent'] });
	render(
		<MemoryRouter>
			<StoragePage />
		</MemoryRouter>
	);
	await waitFor(() => expect(storageApi.onOperationStatusChanged).toHaveBeenCalled());

	act(() => {
		operationListener?.({
			operationId: 'backup-1',
			operation: 'backup',
			trigger: 'manual',
			state: 'partial',
			startedAt: '2026-08-20T10:00:00.000Z',
			finishedAt: '2026-08-20T10:01:00.000Z',
			transferred: 2,
			skipped: 0,
			failed: 1,
			revision: 2,
		});
	});

	const warning = await screen.findByRole('alert');
	expect(warning).toHaveTextContent('Uploaded files; some failed');
	expect(warning.firstElementChild).toHaveClass('text-foreground');
});

describe('the time of the next backup', () => {
	const first = '2026-08-20T03:00:00.000Z';
	const second = '2026-08-21T03:00:00.000Z';
	const shown = (at: string): Promise<HTMLElement> => screen.findByText(new Date(at).toLocaleString());

	beforeEach(() => {
		jest.useFakeTimers({ now: new Date('2026-08-20T02:59:50.000Z') });
		storageApi.getSettings.mockResolvedValue({ ...settings, paths: ['/data/agent'], syncEnabled: true });
		storageApi.getNextRun.mockResolvedValue(first);
		render(
			<MemoryRouter>
				<StoragePage />
			</MemoryRouter>
		);
	});

	afterEach(() => jest.useRealTimers());

	it('is the one after it once a scheduled backup has run', async () => {
		expect(await shown(first)).toBeInTheDocument();
		storageApi.getNextRun.mockResolvedValue(second);
		await act(async () =>
			operationListener?.({
				operationId: 'backup-1',
				operation: 'backup',
				trigger: 'scheduled',
				state: 'succeeded',
				startedAt: first,
				finishedAt: first,
				transferred: 1,
				skipped: 0,
				failed: 0,
				revision: 1,
			})
		);
		expect(await shown(second)).toBeInTheDocument();
	});

	it('is read again only once it has passed, also when that backup told nothing', async () => {
		expect(await shown(first)).toBeInTheDocument();
		storageApi.getNextRun.mockClear().mockResolvedValue(second);
		await act(async () => jest.advanceTimersByTime(9_000));
		expect(storageApi.getNextRun).not.toHaveBeenCalled();
		await act(async () => jest.advanceTimersByTime(7_000));
		expect(await shown(second)).toBeInTheDocument();
		await act(async () => jest.advanceTimersByTime(60_000));
		expect(storageApi.getNextRun).toHaveBeenCalledTimes(1);
	});
});
