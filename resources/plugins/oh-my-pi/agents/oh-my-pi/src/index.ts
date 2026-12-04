import { acpAgent } from '../../../../../../src/main/coding/host/acp';

export default acpAgent({
	// Not in the ACP registry; `omp acp` is from the Oh My Pi README.
	name: 'Oh My Pi',
	command: 'omp',
	args: ['acp'],
	install: 'https://omp.sh',
});
