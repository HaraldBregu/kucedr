import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { VpnLocation } from '@shared/vpn';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useVpn } from '../../../home/browser/vpn';
import { SettingsRow } from '../../components';

export default function VpnRow(): React.JSX.Element {
	const { t } = useTranslation();
	const status = useVpn();
	const [locations, setLocations] = useState<readonly VpnLocation[]>([]);
	const [chosen, setChosen] = useState('');
	const [error, setError] = useState('');
	const provider = status?.provider ?? null;
	useEffect(() => {
		if (provider) void window.browserPane.vpnLocations().then(setLocations);
	}, [provider]);
	const state = status?.state;
	const active = state?.status === 'connected' || state?.status === 'connecting';
	const description = !provider
		? t('settings.browser.connections.vpnNone')
		: state?.status === 'connected'
			? t('settings.browser.connections.vpnConnected', { location: state.location.name })
			: state?.status === 'connecting'
				? t('settings.browser.connections.vpnConnecting', { location: state.location.name })
				: state?.status === 'error'
					? t('settings.browser.connections.vpnError', { reason: state.reason })
					: t('settings.browser.connections.vpnDescription', { provider: provider.name });
	const run = async (work: Promise<void>): Promise<void> => {
		setError('');
		try {
			await work;
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : String(cause));
		}
	};
	return (
		<SettingsRow
			title={t('settings.browser.connections.vpn')}
			description={error || description}
			actionClassName="w-auto justify-end gap-2"
			actions={
				provider ? (
					<>
						<Select value={chosen} onValueChange={(value) => setChosen(value ?? '')} disabled={active}>
							<SelectTrigger size="sm" className="w-40 text-xs [&_svg]:size-3" aria-label={t('settings.browser.connections.vpnLocation')}>
								<SelectValue placeholder={t('settings.browser.connections.vpnLocation')}>
									{locations.find((item) => item.id === chosen)?.name}
								</SelectValue>
							</SelectTrigger>
							<SelectContent>
								{locations.map((location) => (
									<SelectItem key={location.id} value={location.id}>
										{location.name}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						{active ? (
							<Button type="button" variant="outline" onClick={() => void run(window.browserPane.vpnDisconnect())}>
								{t('settings.browser.connections.vpnDisconnect')}
							</Button>
						) : (
							<Button type="button" disabled={!chosen} onClick={() => void run(window.browserPane.vpnConnect(chosen))}>
								{t('settings.browser.connections.vpnConnect')}
							</Button>
						)}
					</>
				) : null
			}
		/>
	);
}
