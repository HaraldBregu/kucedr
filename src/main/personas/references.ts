import { PLUGIN_SCRIPT_TYPES } from '../../shared/plugin_types';
import { listApps } from '../apps/app_list';
import { getMcpServers } from '../mcp';
import { listModes } from '../agent/modes/list';
import { pluginScripts } from '../plugins';
import type { PersonaReferences } from './resolve';

export const references: PersonaReferences = {
	mcp: (id) => Object.hasOwn(getMcpServers(), id),
	mode: (id) => listModes().some((mode) => mode.id === id),
	app: (id) => listApps().some((app) => app.id === id),
	script: (id) => PLUGIN_SCRIPT_TYPES.some((type) => pluginScripts(type).some((script) => script.name === id)),
};
