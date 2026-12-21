import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ComputerStatus } from '@shared/computer';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import {
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
	SettingsSection,
} from '../../components';

export default function ComputerSettingsPage(): React.JSX.Element {
	const { t } = useTranslation();
	const [status, setStatus] = useState<ComputerStatus | null>(null);
	const reload = (): void => void window.app.computerStatus().then(setStatus);
	// The grants change in System Settings, outside the app, so they are read again on return.
	useEffect(() => {
		reload();
		window.addEventListener('focus', reload);
		return () => window.removeEventListener('focus', reload);
	}, []);

	return (
		<SettingsPageShell>
			<SettingsPageHeader title={t('settings.computer.title')} description={t('settings.computer.description')} />
			{status ? (
				<SettingsPanel>
					<SettingsRow
						title={t('settings.computer.enable')}
						description={t('settings.computer.enableDescription')}
						actionClassName="w-auto justify-end"
						actions={
							<Switch
								checked={status.enabled}
								aria-label={t('settings.computer.enable')}
								onCheckedChange={(checked) => void window.app.computerSet(checked).then(setStatus)}
							/>
						}
					/>
				</SettingsPanel>
			) : null}
			{status?.accessibility !== null && status ? (
				<SettingsSection title={t('settings.computer.permissions')} description={t('settings.computer.permissionsDescription')}>
					<SettingsPanel>
						<SettingsRow
							title={t('settings.computer.accessibility')}
							description={t(status.accessibility ? 'settings.computer.granted' : 'settings.computer.accessibilityMissing')}
							actionClassName="w-auto justify-end"
							actions={
								status.accessibility ? null : (
									<Button
										type="button"
										variant="outline"
										onClick={() =>
											void window.app.computerAskAccessibility().then((next) => {
												setStatus(next);
												if (!next.accessibility) void window.app.openSystemPreference('Accessibility');
											})
										}
									>
										{t('settings.computer.allow')}
									</Button>
								)
							}
						/>
						<SettingsRow
							title={t('settings.computer.screenRecording')}
							description={t(
								status.screenRecording === 'granted' ? 'settings.computer.granted' : 'settings.computer.screenRecordingMissing'
							)}
							actionClassName="w-auto justify-end"
							actions={
								status.screenRecording === 'granted' ? null : (
									<Button type="button" variant="outline" onClick={() => void window.app.openSystemPreference('ScreenCapture')}>
										{t('settings.computer.openSettings')}
									</Button>
								)
							}
						/>
					</SettingsPanel>
					<SettingsNotice>{t('settings.computer.relaunch')}</SettingsNotice>
				</SettingsSection>
			) : null}
		</SettingsPageShell>
	);
}
