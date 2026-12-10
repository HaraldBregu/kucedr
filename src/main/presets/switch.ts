import { getSites, setSites } from '../agent/sandbox/sites';
import { mcpSwitch } from './mcpswitch';
import { getMask, setMask } from '../mask/settings';
import { getKeepLess, getReopenTabs, setKeepLess, setReopenTabs } from '../settings_store';

export interface PresetSwitch {
	readonly get: () => boolean;
	readonly set: (value: boolean) => void;
	readonly ready?: () => boolean;
}

export const MCP_PREFIX = 'mcp:';

const switches: Record<string, PresetSwitch> = {
	personal: {
		get: () => getMask().personal,
		set: (personal) => void setMask({ ...getMask(), personal }),
	},
	sites: {
		get: () => getSites().strict,
		set: (strict) => void setSites({ ...getSites(), strict }),
	},
	keep: { get: getKeepLess, set: (enabled) => void setKeepLess(enabled) },
	tabs: { get: getReopenTabs, set: setReopenTabs },
};

export const SETTING_IDS = Object.keys(switches);

export function presetSwitch(id: string): PresetSwitch | undefined {
	if (id.startsWith(MCP_PREFIX)) return mcpSwitch(id.slice(MCP_PREFIX.length));
	return Object.hasOwn(switches, id) ? switches[id] : undefined;
}
