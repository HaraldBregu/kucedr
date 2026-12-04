import { acpAgent } from '../../../../../../src/main/coding/host/acp';

export default acpAgent({
	name: 'Factory Droid',
	command: 'droid',
	args: ['exec', '--output-format', 'acp-daemon'],
	env: { DROID_DISABLE_AUTO_UPDATE: 'true', FACTORY_DROID_AUTO_UPDATE_ENABLED: 'false' },
	install: 'npm install -g droid',
});
