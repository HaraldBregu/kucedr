import { createRequire } from 'node:module';
import path from 'node:path';
import { acpAgent } from '../../../../../../src/main/coding/host/acp';

// The droid binary from @factory/cli-<platform>-<arch>, installed with this plugin.
const bundled = (): string | undefined => {
	try {
		const root = path.dirname(
			createRequire(import.meta.url).resolve(`@factory/cli-${process.platform}-${process.arch}/package.json`)
		);
		return path.join(root, 'bin', process.platform === 'win32' ? 'droid.exe' : 'droid');
	} catch {
		return undefined;
	}
};

// Factory Droid over ACP. It signs in through Factory's device pairing in the browser and keeps
// the sign-in in its own credential store.
export default acpAgent({
	name: 'Factory Droid',
	command: bundled() ?? 'droid',
	args: ['exec', '--output-format', 'acp-daemon'],
	env: { DROID_DISABLE_AUTO_UPDATE: 'true', FACTORY_DROID_AUTO_UPDATE_ENABLED: 'false' },
	install: 'npm install -g droid',
	login: 'device-pairing',
});
