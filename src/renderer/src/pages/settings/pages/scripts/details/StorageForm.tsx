import { useState } from 'react';
import { AlertTriangle, LoaderCircle } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { storages } from '@/lib/providers';
import type { StorageProvider, StorageProviderInput } from '@shared/storage_types';
import { getErrorMessage } from '../../../../start/setupConstants';
import { SettingsField, SettingsNotice } from '../../../components';

const FIELDS = [
	{ key: 'name', type: 'text', placeholder: '' },
	{ key: 'bucket', type: 'text', placeholder: 'my-bucket' },
	{ key: 'region', type: 'text', placeholder: 'us-east-1' },
	{ key: 'endpoint', type: 'url', placeholder: 'https://s3.example.com' },
	{ key: 'accessKeyId', type: 'text', placeholder: '' },
	{ key: 'secretAccessKey', type: 'password', placeholder: '' },
	{ key: 'passphrase', type: 'password', placeholder: '' },
] as const;

interface StorageFormProps {
	readonly provider?: StorageProvider;
	readonly onSaved: (provider: StorageProvider) => void;
	readonly onCancel?: () => void;
	readonly enabledPresetIds: readonly string[];
	readonly initialPresetId?: string;
}

export default function StorageForm({
	provider,
	onSaved,
	onCancel,
	enabledPresetIds,
	initialPresetId,
}: StorageFormProps): React.JSX.Element {
	const { t } = useTranslation();
	const presets = storages().filter((entry) =>
		enabledPresetIds.includes(`${entry.provider.id}/${entry.id}`)
	);
	const [presetId, setPresetId] = useState(initialPresetId ?? 'custom');
	const preset = presets.find((entry) => entry.id === presetId);
	const [draft, setDraft] = useState<StorageProviderInput>({
		id: provider?.id,
		name: provider?.name ?? preset?.name ?? '',
		bucket: provider?.bucket ?? '',
		region: provider?.region ?? preset?.metadata.region ?? 'us-east-1',
		endpoint: provider?.endpoint ?? '',
		accessKeyId: provider?.accessKeyId ?? '',
		secretAccessKey: '',
		passphrase: '',
		forcePathStyle: provider?.forcePathStyle ?? preset?.metadata.forcePathStyle ?? false,
	});
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState('');
	const [confirmation, setConfirmation] = useState('');
	const mismatch = !!draft.passphrase && draft.passphrase !== confirmation;
	const canSave =
		!mismatch &&
		[draft.name, draft.bucket, draft.region, draft.accessKeyId].every((value) => value.trim()) &&
		(!preset || !!draft.endpoint.trim()) &&
		(provider?.hasSecretAccessKey || !!draft.secretAccessKey?.trim());

	return (
		<Card size="sm" className="gap-0! py-0!">
			<CardHeader className="border-b border-border/60 px-4! py-4!">
				<CardTitle>
					<h2 className="text-sm font-medium" id="storage-form-title">
						{t(provider ? 'settings.storageProviders.editTitle' : 'settings.storageProviders.add')}
					</h2>
				</CardTitle>
				<CardDescription className="text-xs">
					{t('settings.storageProviders.formDescription')}
				</CardDescription>
			</CardHeader>
			<CardContent className="p-4!">
				<form
					className="grid gap-4"
					aria-labelledby="storage-form-title"
					onSubmit={(event) => {
						event.preventDefault();
						if (saving || !canSave) return;
						setSaving(true);
						setError('');
						void window.storage
							.saveProvider(draft)
							.then((saved) => {
								setDraft((current) => ({ ...current, passphrase: '' }));
								setConfirmation('');
								onSaved(saved);
							})
							.catch((err: unknown) => {
								setError(getErrorMessage(err, t('settings.storageProviders.saveError')));
							})
							.finally(() => setSaving(false));
					}}
				>
					{error && (
						<SettingsNotice variant="destructive" icon={AlertTriangle}>
							{error}
						</SettingsNotice>
					)}
					<fieldset disabled={saving} className="grid min-w-0 gap-4 sm:grid-cols-2">
						{!provider && presets.length > 0 && (
							<SettingsField
								id="storage-preset"
								label={t('settings.storageProviders.fields.provider')}
								className="sm:col-span-2"
							>
								<Select
									value={presetId}
									onValueChange={(value) => {
										const selected = presets.find((entry) => entry.id === value);
										setPresetId(value ?? 'custom');
										setDraft((current) => ({
											...current,
											name: selected?.name ?? current.name,
											region: selected?.metadata.region ?? 'us-east-1',
											endpoint: '',
											forcePathStyle: selected?.metadata.forcePathStyle ?? false,
										}));
									}}
								>
									<SelectTrigger id="storage-preset" className="w-full">
										<SelectValue>
											{preset?.name ?? t('settings.storageProviders.custom')}
										</SelectValue>
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="custom">{t('settings.storageProviders.custom')}</SelectItem>
										{presets.map((entry) => (
											<SelectItem key={entry.id} value={entry.id}>
												{entry.name}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</SettingsField>
						)}
						{FIELDS.map((field) => {
							const description =
								field.key === 'endpoint'
									? preset
										? t('settings.storageProviders.presetEndpointHint', {
												endpoint: preset.metadata.endpointTemplate ?? '',
											})
										: t('settings.storageProviders.endpointHint')
									: field.key === 'secretAccessKey' && provider?.hasSecretAccessKey
										? t('settings.storageProviders.secretHint')
										: field.key === 'passphrase'
											? t(
													provider?.hasPassphrase
														? 'settings.storageProviders.passphraseSavedHint'
														: 'settings.storageProviders.passphraseHint'
												)
											: undefined;
							return (
								<SettingsField
									key={field.key}
									id={`storage-${field.key}`}
									label={t(`settings.storageProviders.fields.${field.key}`)}
									description={description}
									className={
										field.key === 'endpoint' || field.key === 'name' || field.key === 'passphrase'
											? 'sm:col-span-2'
											: undefined
									}
								>
									<Input
										id={`storage-${field.key}`}
										type={field.type}
										autoComplete="off"
										autoFocus={field.key === 'name'}
										spellCheck={false}
										disabled={field.key === 'passphrase' && draft.passphrase === null}
										aria-describedby={description ? `storage-${field.key}-description` : undefined}
										required={
											(field.key !== 'endpoint' || !!preset) &&
											field.key !== 'passphrase' &&
											!(field.key === 'secretAccessKey' && provider?.hasSecretAccessKey)
										}
										placeholder={
											field.key === 'endpoint'
												? (preset?.metadata.endpointTemplate ?? field.placeholder)
												: field.key === 'secretAccessKey'
													? (provider?.secretHint ?? field.placeholder)
													: field.key === 'name'
														? t('settings.storageProviders.namePlaceholder', 'My storage')
														: field.placeholder
										}
										value={draft[field.key] ?? ''}
										onChange={(event) =>
											setDraft((current) => ({ ...current, [field.key]: event.target.value }))
										}
									/>
								</SettingsField>
							);
						})}
						{draft.passphrase && (
							<SettingsField
								id="storage-passphrase-confirm"
								label={t('settings.privacy.lock.confirm')}
								description={
									confirmation && mismatch ? t('settings.privacy.lock.mismatch') : undefined
								}
								className="sm:col-span-2"
							>
								<Input
									id="storage-passphrase-confirm"
									type="password"
									autoComplete="off"
									spellCheck={false}
									required
									aria-invalid={!!confirmation && mismatch}
									aria-describedby={
										confirmation && mismatch ? 'storage-passphrase-confirm-description' : undefined
									}
									value={confirmation}
									onChange={(event) => setConfirmation(event.target.value)}
								/>
							</SettingsField>
						)}
						{provider?.hasPassphrase && (
							<SettingsField
								id="storage-passphrase-remove"
								label={t('settings.storageProviders.fields.removePassphrase')}
								description={t('settings.storageProviders.removePassphraseHint')}
								className="sm:col-span-2"
							>
								<Switch
									id="storage-passphrase-remove"
									checked={draft.passphrase === null}
									onCheckedChange={(checked) =>
										setDraft((current) => ({ ...current, passphrase: checked ? null : '' }))
									}
								/>
							</SettingsField>
						)}
						<SettingsField
							id="storage-path-style"
							label={t('settings.storageProviders.fields.forcePathStyle')}
						>
							<Switch
								id="storage-path-style"
								checked={draft.forcePathStyle}
								onCheckedChange={(checked) =>
									setDraft((current) => ({ ...current, forcePathStyle: checked }))
								}
							/>
						</SettingsField>
					</fieldset>
					<div className="flex justify-end gap-2">
						{onCancel && (
							<Button type="button" variant="outline" disabled={saving} onClick={onCancel}>
								{t('common.cancel')}
							</Button>
						)}
						<Button type="submit" disabled={saving || !canSave}>
							{saving && <LoaderCircle className="size-3.5 animate-spin" />}
							{t('common.save')}
						</Button>
					</div>
				</form>
			</CardContent>
		</Card>
	);
}
