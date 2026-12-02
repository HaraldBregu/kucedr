import React, { useEffect, useState } from 'react';
import { AlertTriangle, Download, FolderSync, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { StorageOperationStatus, StorageProvider } from '@shared/storage_types';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import StorageForm from '../../settings/pages/scripts/details/StorageForm';
import {
	SettingsEmptyState,
	SettingsNotice,
	SettingsRow,
	SettingsSection,
} from '../../settings/components';
import { getErrorMessage } from '../setupConstants';
import { SetupStepHeader } from './SetupStepHeader';

type SetupRestoreStepProps = {
	readonly onStatusChange: (status: StorageOperationStatus | undefined) => void;
};

export function SetupRestoreStep({ onStatusChange }: SetupRestoreStepProps): React.JSX.Element {
	const { t } = useTranslation();
	const [provider, setProvider] = useState<StorageProvider>();
	const [paths, setPaths] = useState<string[]>([]);
	const [status, setStatus] = useState<StorageOperationStatus>();
	const [starting, setStarting] = useState(false);
	const [error, setError] = useState('');
	const busy = starting || status?.state === 'running';

	useEffect(() => {
		void window.storage
			.listProviders()
			.then((saved) => setProvider((current) => current ?? saved[0]))
			.catch((caught: unknown) =>
				setError(getErrorMessage(caught, t('settings.storageProviders.loadError')))
			);
		return window.storage.onOperationStatusChanged((next) => {
			if (next.operation !== 'restore') return;
			setStatus((current) => (current && current.revision >= next.revision ? current : next));
		});
	}, [t]);

	useEffect(() => onStatusChange(status), [onStatusChange, status]);

	const pickFolders = (): void => {
		setError('');
		void window.storage
			.pickFolders()
			.then((selected) => setPaths((current) => [...new Set([...current, ...selected])]))
			.catch(() => setError(t('settings.storage.errors.pickFolders')));
	};

	const restore = async (): Promise<void> => {
		if (!provider) return;
		setStarting(true);
		setError('');
		try {
			const settings = await window.storage.getSettings();
			await window.storage.saveSettings({
				...settings,
				serviceId: 'backup-s3',
				providerId: provider.id,
				paths,
				syncEnabled: false,
			});
			const running = await window.storage.restore();
			setStatus((current) => (current && current.revision >= running.revision ? current : running));
		} catch (caught) {
			setError(getErrorMessage(caught, t('settings.storage.errors.pull')));
		} finally {
			setStarting(false);
		}
	};

	return (
		<div className="mx-auto flex w-full max-w-3xl flex-col gap-6 py-8">
			<SetupStepHeader
				title={t('start.steps.restore.title')}
				description={t('start.steps.restore.description')}
			/>
			{error && (
				<SettingsNotice variant="destructive" icon={AlertTriangle}>
					{error}
				</SettingsNotice>
			)}
			<StorageForm
				key={provider?.id ?? 'new'}
				provider={provider}
				enabledPresetIds={[]}
				onSaved={setProvider}
			/>
			{provider && (
				<SettingsSection
					title={t('settings.storage.sync.title')}
					description={t('start.steps.restore.folders')}
					action={
						<Button
							variant="outline"
							size="icon-sm"
							aria-label={t('settings.storage.sync.addFolders')}
							disabled={busy}
							onClick={pickFolders}
						>
							<Plus className="size-3" />
						</Button>
					}
				>
					<Card size="sm" className="gap-0! py-0!">
						<CardContent className="p-0!">
							{paths.length === 0 && (
								<SettingsEmptyState title={t('start.steps.restore.empty')} />
							)}
							{paths.map((selectedPath) => (
								<SettingsRow
									key={selectedPath}
									title={t('settings.storage.sync.folder')}
									description={selectedPath}
									className="grid-cols-[minmax(0,1fr)_auto] [&_p]:break-all"
									actionClassName="ml-auto w-auto justify-end"
									actions={
										<Button
											variant="ghost"
											size="icon-sm"
											aria-label={t('settings.storage.sync.removeFolder')}
											disabled={busy}
											onClick={() =>
												setPaths((current) => current.filter((entry) => entry !== selectedPath))
											}
										>
											<Trash2 className="size-3" />
										</Button>
									}
								/>
							))}
						</CardContent>
					</Card>
					<div>
						<Button disabled={busy || paths.length === 0} onClick={() => void restore()}>
							<Download className="size-3.5" />
							{busy ? t('settings.storage.pulling') : t('settings.storage.restore')}
						</Button>
					</div>
				</SettingsSection>
			)}
			{status && (
				<div role="status" aria-live="polite" aria-atomic="true">
					<SettingsNotice
						icon={status.state === 'running' || status.state === 'succeeded' ? FolderSync : AlertTriangle}
						variant={status.state === 'failed' ? 'destructive' : 'default'}
					>
						{t(`settings.storage.operation.restore.${status.state}`, {
							count: status.transferred,
							failed: status.failed,
							error: status.error || t('settings.storage.errors.pull'),
						})}
					</SettingsNotice>
				</div>
			)}
		</div>
	);
}
