import { getSites, setSites } from '../agent/sandbox/sites';
import type { PresetValue } from '../../shared/presets';
import { mcpSwitch } from './mcpswitch';
import { specialistSwitch } from './specialistswitch';
import { themeSwitch } from './themeswitch';
import { getMask, setMask } from '../mask/settings';
import { getKeepLess, getReopenTabs, setKeepLess, setReopenTabs } from '../settings_store';

export interface PresetSwitch {
	readonly get: () => PresetValue;
	readonly set: (value: PresetValue) => void;
	readonly ready?: (value: PresetValue) => boolean;
}

export const MCP_PREFIX = 'mcp:';

const switches: Record<string, PresetSwitch> = {
	personal: {
		get: () => getMask().personal,
		set: (personal) => void setMask({ ...getMask(), personal: personal === true }),
	},
	sites: {
		get: () => getSites().strict,
		set: (strict) => void setSites({ ...getSites(), strict: strict === true }),
	},
	keep: { get: getKeepLess, set: (enabled) => void setKeepLess(enabled === true) },
	tabs: { get: getReopenTabs, set: (enabled) => setReopenTabs(enabled === true) },
};

const values: Record<string, PresetSwitch> = { theme: themeSwitch, specialist: specialistSwitch };

export const SETTING_IDS = Object.keys(switches);

export function presetSwitch(id: string): PresetSwitch | undefined {
	if (id.startsWith(MCP_PREFIX)) return mcpSwitch(id.slice(MCP_PREFIX.length));
	if (Object.hasOwn(values, id)) return values[id];
	return Object.hasOwn(switches, id) ? switches[id] : undefined;
}
