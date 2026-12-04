import { acpAgent } from '../../../../../../src/main/coding/host/acp';

export default acpAgent({
	name: 'Cursor',
	command: 'cursor-agent',
	args: ['acp'],
	install: 'https://cursor.com/cli',
});
