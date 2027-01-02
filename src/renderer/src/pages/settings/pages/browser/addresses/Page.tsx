import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MapPin, Pencil, Trash2 } from '@kucedr/icons';
import { ADDRESS_FIELDS, type BrowserAddress } from '@shared/browser_import';
import { Button } from '@/components/ui/button';
import {
	SettingsEmptyState,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
} from '../../../components';
import { EditDialog } from '../EditDialog';

export default function BrowserAddressesPage(): React.JSX.Element {
	const { t } = useTranslation();
	const [addresses, setAddresses] = useState<BrowserAddress[] | null>(null);
	const [editing, setEditing] = useState<{ id: string | null; values: Record<string, string> } | null>(null);
	const reload = (): void => void window.browserPane.addressesList().then(setAddresses);
	useEffect(reload, []);

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.browser.addressesPage.title')}
				description={t('settings.browser.addressesPage.description')}
				action={
					<Button type="button" variant="outline" onClick={() => setEditing({ id: null, values: {} })}>
						{t('settings.browser.addressesPage.add')}
					</Button>
				}
			/>
			<SettingsPanel>
				{addresses?.length === 0 ? (
					<SettingsEmptyState icon={MapPin} title={t('settings.browser.addressesPage.empty')} />
				) : null}
				{(addresses ?? []).map((address) => (
					<SettingsRow
						key={address.id}
						title={address.name || address.organization || address.email || address.tel || address.street || ''}
						description={[address.street, address.postal, address.city, address.country].filter(Boolean).join(', ')}
						actionClassName="w-auto justify-end gap-1"
						actions={
							<>
								<Button
									type="button"
									variant="ghost"
									size="icon-sm"
									aria-label={t('common.edit')}
									title={t('common.edit')}
									onClick={() => {
										const { id, ...values } = address;
										setEditing({ id, values });
									}}
								>
									<Pencil />
								</Button>
								<Button
									type="button"
									variant="ghost"
									size="icon-sm"
									aria-label={t('common.delete')}
									title={t('common.delete')}
									onClick={() => void window.browserPane.addressesDelete(address.id).then((deleted) => deleted && reload())}
								>
									<Trash2 />
								</Button>
							</>
						}
					/>
				))}
			</SettingsPanel>
			<EditDialog
				title={t(editing?.id ? 'settings.browser.addressesPage.edit' : 'settings.browser.addressesPage.add')}
				description={t('settings.browser.addressesPage.editDescription')}
				fields={ADDRESS_FIELDS.map((name) => ({ name, label: t(`settings.browser.addressesPage.fields.${name}`) }))}
				values={editing?.values ?? null}
				onClose={() => setEditing(null)}
				onSave={async (values) => {
					if (!editing) return;
					await window.browserPane.addressesSave(editing.id, values);
					reload();
				}}
			/>
		</SettingsPageShell>
	);
}
