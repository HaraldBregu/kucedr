import { getSites, setSites } from '../agent/sandbox/sites';
import { getMask, setMask } from '../mask/settings';
import { getKeepLess, getReopenTabs, setKeepLess, setReopenTabs } from '../settings_store';

export interface PresetSwitch {
	readonly get: () => boolean;
	readonly set: (value: boolean) => void;
}

// Each switch reads and writes through the function its settings page already calls.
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

export function presetSwitch(id: string): PresetSwitch | undefined {
	return Object.hasOwn(switches, id) ? switches[id] : undefined;
}
