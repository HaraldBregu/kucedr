import OpenAI from 'openai';

export async function* first<T>(
	stream: AsyncIterable<T> & { controller: AbortController },
	until: number | undefined
): AsyncGenerator<T> {
	let late = false;
	const timer =
		until === undefined
			? undefined
			: setTimeout(() => {
					late = true;
					stream.controller.abort();
				}, until - Date.now());
	try {
		for await (const event of stream) {
			clearTimeout(timer);
			yield event;
		}
	} catch (error) {
		if (!late) throw error;
	} finally {
		clearTimeout(timer);
	}
	if (late) throw new OpenAI.APIConnectionTimeoutError();
}
