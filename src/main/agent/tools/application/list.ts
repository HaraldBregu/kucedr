import { pluginScripts } from '../../../plugins';

export function listScripts() {
	return pluginScripts().map(({ name, title, description }) => ({ name, title, description }));
}
