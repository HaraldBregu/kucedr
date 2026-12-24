import { camera, microphone, screen } from '../../recorder';
import { recordingOwners } from './store';

export function endRecordings(voiceSessionId: string): void {
	for (const recorder of [camera, microphone, screen])
		for (const [id, owner] of recordingOwners.get(recorder) ?? [])
			if (owner.runId.startsWith(`${voiceSessionId}:`) && recorder.get(id)?.duration === undefined)
				recorder.stop(id);
}
