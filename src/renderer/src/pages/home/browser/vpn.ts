import { useEffect, useState } from 'react';
import type { VpnStatus } from '../../../../../shared/vpn';

export function useVpn(): VpnStatus | null {
	const [status, setStatus] = useState<VpnStatus | null>(null);
	useEffect(() => {
		void window.browserPane.vpn().then(setStatus);
		return window.browserPane.onVpnChanged(setStatus);
	}, []);
	return status;
}
