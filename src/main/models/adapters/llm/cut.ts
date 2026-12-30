import { phrase } from '../../../phrase';

// Its code makes the call go again while nothing of the reply was shown.
export function cut(): Error {
	return Object.assign(new Error(phrase('replyCut')), { code: 'ECONNRESET' });
}
