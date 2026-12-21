// USD per 1M units, from https://developers.openai.com/api/docs/pricing (2026-12-10).
const TTS_PER_CHARACTER = 30;
const STT = { input: 1.25, output: 5, minute: 0.003 };
const IMAGE = { text: 5, image: 8, output: 30 };
// gpt-realtime-2.1-mini, from the same page.
const REALTIME = {
	text: 0.6,
	cachedText: 0.06,
	audio: 10,
	cachedAudio: 0.3,
	image: 0.8,
	cachedImage: 0.08,
	textOutput: 2.4,
	audioOutput: 20,
};
// The app reports realtime usage itself, so a negative count must not turn into credit.
const count = (value: unknown) => Math.max(0, Number(value) || 0);

// deno-lint-ignore no-explicit-any
export function cost(kind: string, usage: any, characters: number): number { // eslint-disable-line @typescript-eslint/no-explicit-any
	if (kind === 'tts') return (characters * TTS_PER_CHARACTER) / 1e6;
	if (!usage) return 0;
	if (kind === 'llm') return Number(usage.cost) || 0;
	if (kind === 'stt') {
		if (usage.type === 'duration') return ((Number(usage.seconds) || 0) / 60) * STT.minute;
		return ((usage.input_tokens ?? 0) * STT.input + (usage.output_tokens ?? 0) * STT.output) / 1e6;
	}
	if (kind === 'realtime') {
		const input = usage.input_token_details ?? {};
		const cached = input.cached_tokens_details ?? {};
		const output = usage.output_token_details ?? {};
		const fresh = (all: unknown, hit: unknown) => Math.max(0, count(all) - count(hit));
		return (
			fresh(input.text_tokens, cached.text_tokens) * REALTIME.text +
			count(cached.text_tokens) * REALTIME.cachedText +
			fresh(input.audio_tokens, cached.audio_tokens) * REALTIME.audio +
			count(cached.audio_tokens) * REALTIME.cachedAudio +
			fresh(input.image_tokens, cached.image_tokens) * REALTIME.image +
			count(cached.image_tokens) * REALTIME.cachedImage +
			count(output.text_tokens) * REALTIME.textOutput +
			count(output.audio_tokens) * REALTIME.audioOutput
		) / 1e6;
	}
	const details = usage.input_tokens_details ?? {};
	const text = details.text_tokens ?? usage.input_tokens ?? 0;
	return (text * IMAGE.text + (details.image_tokens ?? 0) * IMAGE.image + (usage.output_tokens ?? 0) * IMAGE.output) / 1e6;
}
