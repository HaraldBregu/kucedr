import type { RealtimeVoiceAdapter } from '../models/adapters/realtime_voice/realtime_voice_types';
import { restore } from './restore';
import { session } from './session';

const NOTE =
	'Text in square brackets such as [EMAIL_1] stands for a value hidden from you. Never read it aloud or spell it out; refer to it by what it is, such as "your email".';

// Hides sensitive values in the text a voice session sends (instructions, history, context for a
// turn, tool results) and puts them back in the reply transcript and tool arguments. Speech is
// audio and goes as it is: what the user says reaches the provider, and a placeholder the model
// speaks cannot be swapped back, hence the note in the instructions.
export function voice(adapter: RealtimeVoiceAdapter): RealtimeVoiceAdapter {
	return {
		async connect(request, emit, signal) {
			const masker = session();
			const whole = (text: string, json = false): string => {
				const restorer = restore(masker.values, json);
				return restorer.push(text) + restorer.flush();
			};
			const transcripts = new Map<string, ReturnType<typeof restore>>();
			const args = new Map<string, ReturnType<typeof restore>>();
			for (const text of [request.instructions, ...request.history.map((message) => message.text)])
				masker.hide(text);
			const { contextForTurn } = request;
			const connection = await adapter.connect(
				{
					...request,
					instructions: `${NOTE}\n\n${masker.hide(request.instructions)}`,
					history: request.history.map((message) => ({ ...message, text: masker.hide(message.text) })),
					...(contextForTurn
						? { contextForTurn: async (transcript: string) => masker.hide(await contextForTurn(transcript)) }
						: {}),
				},
				(event) => {
					if (event.type === 'assistant_transcript_delta') {
						const restorer = transcripts.get(event.itemId) ?? restore(masker.values);
						transcripts.set(event.itemId, restorer);
						const delta = restorer.push(event.delta);
						if (delta) emit({ ...event, delta });
					} else if (event.type === 'assistant_transcript_final') {
						const rest = transcripts.get(event.itemId)?.flush();
						transcripts.delete(event.itemId);
						if (rest)
							emit({ type: 'assistant_transcript_delta', itemId: event.itemId, responseId: event.responseId, delta: rest });
						emit({ ...event, transcript: whole(event.transcript) });
					} else if (event.type === 'tool_call_args_delta') {
						const restorer = args.get(event.callId) ?? restore(masker.values, true);
						args.set(event.callId, restorer);
						const delta = restorer.push(event.delta);
						if (delta) emit({ ...event, delta });
					} else if (event.type === 'tool_call') {
						args.delete(event.callId);
						emit({ ...event, arguments: whole(event.arguments, true), masked: event.arguments });
					} else emit(event);
				},
				signal
			);
			return {
				appendAudio: (audio) => connection.appendAudio(audio),
				interrupt: () => connection.interrupt(),
				...(connection.say ? { say: (text: string) => connection.say!(masker.hide(text)) } : {}),
				addToolResult: (callId, output) => connection.addToolResult(callId, masker.hide(output)),
				stop: () => connection.stop(),
			};
		},
	};
}
