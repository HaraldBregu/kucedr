import { acpAgent } from '../../../../../../src/main/coding/host/acp';

export default acpAgent({
	name: 'OpenCode',
	command: 'opencode',
	args: ['acp'],
	install: 'https://opencode.ai',
});
