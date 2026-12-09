import { typedInvokeUnwrap, typedOn } from '../shared/ipc_types';
import { EventsChannels } from '../shared/ipc_channels_definitions';
import type { EventsApi } from './index.d';

export const events: EventsApi = {
	board: () => {
		return typedInvokeUnwrap(EventsChannels.board);
	},
	onChanged: (listener) => {
		return typedOn(EventsChannels.changed, () => listener());
	},
};
