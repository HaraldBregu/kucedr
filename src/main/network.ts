import { createSocket } from 'node:dgram';
import { networkInterfaces, release } from 'node:os';

const MACOS_15 = 24;
const DISCARD_PORT = 9;

export async function askForLocalNetwork(): Promise<'granted' | 'unknown'> {
	if (Number.parseInt(release(), 10) < MACOS_15) return 'granted';
	for (const [name, addresses] of Object.entries(networkInterfaces())) {
		if (!addresses?.some(({ address, internal }) => !internal && address.startsWith('fe80:'))) continue;
		const socket = createSocket('udp6');
		socket.connect(DISCARD_PORT, `fe80::1%${name}`, () => socket.close());
	}
	return 'unknown';
}
