import { ragJob } from './job';
import { phrase } from '../../../phrase';

export function cancelRagIndexing(): void {
	ragJob().controller?.abort(new Error(phrase('knowledgeCancelled')));
}
