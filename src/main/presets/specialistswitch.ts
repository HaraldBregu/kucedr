import { readSpecialist } from '../specialists/read';
import { setSpecialist } from '../specialists/set';
import { ALL_WORKSPACES, getActiveSpecialist } from '../specialists/state';
import type { PresetSwitch } from './switch';

/** The specialist on in every workspace that has none of its own, or `null`. */
export const specialistSwitch: PresetSwitch = {
	get: () => getActiveSpecialist(ALL_WORKSPACES)?.name ?? null,
	set: (value) =>
		typeof value === 'string'
			? setSpecialist(ALL_WORKSPACES, value, readSpecialist(value).hash)
			: setSpecialist(ALL_WORKSPACES, null),
	ready: (value) => {
		if (typeof value !== 'string') return true;
		try {
			readSpecialist(value);
			return true;
		} catch {
			return false;
		}
	},
};
