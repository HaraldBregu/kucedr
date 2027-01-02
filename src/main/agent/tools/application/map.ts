import { channelSession } from '../../../channels/session';
import { executionScope } from '../../execution/scope';
import { bail } from '../web/browser/bail';
import { observe } from '../web/browser/observe';
import { run } from '../web/browser/run';

export interface MapInput {
	latitude: number;
	longitude: number;
	zoom?: number;
	marker?: boolean;
}

// Opens OpenStreetMap in the browser pane, centred on the point. ponytail: one marker at most, the site's URL takes no more.
export async function map({ latitude, longitude, zoom = 13, marker }: MapInput, signal?: AbortSignal): Promise<string> {
	const url = new URL('https://www.openstreetmap.org/');
	if (marker) {
		url.searchParams.set('mlat', String(latitude));
		url.searchParams.set('mlon', String(longitude));
	}
	url.hash = `map=${zoom}/${latitude}/${longitude}`;
	const scope = executionScope.getStore();
	if (scope && !scope.interactive && channelSession(scope.sessionId))
		return `The user is in a chat app and cannot see the browser pane, so it was not opened. Send them this address: ${url.href}`;
	return observe(() => bail(() => run({ action: 'open', url: url.href }, signal), signal));
}
