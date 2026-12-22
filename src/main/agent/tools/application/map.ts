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
export function map({ latitude, longitude, zoom = 13, marker }: MapInput, signal?: AbortSignal): Promise<string> {
	const url = new URL('https://www.openstreetmap.org/');
	if (marker) {
		url.searchParams.set('mlat', String(latitude));
		url.searchParams.set('mlon', String(longitude));
	}
	url.hash = `map=${zoom}/${latitude}/${longitude}`;
	return observe(() => bail(() => run({ action: 'open', url: url.href }, signal), signal));
}
