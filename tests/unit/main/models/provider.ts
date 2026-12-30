export type Sent = { url: string; method: string; headers: Headers; body: unknown };

const parts = async (form: FormData): Promise<Record<string, string>> => {
	const values: Record<string, string> = {};
	for (const [key, value] of form.entries())
		values[key] = typeof value === 'string' ? value : `${value.type} ${Buffer.from(await value.arrayBuffer()).toString('base64')}`;
	return values;
};

export class FakeProvider {
	readonly sent: Sent[] = [];

	constructor(answers: Record<string, unknown[]>) {
		const left = new Map(Object.entries(answers).map(([url, list]) => [url, [...list]]));
		jest.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
			const url = input instanceof Request ? input.url : String(input);
			init?.signal?.throwIfAborted();
			const body = init?.body;
			this.sent.push({
				url,
				method: init?.method ?? 'GET',
				headers: new Headers(init?.headers),
				body: body instanceof FormData ? await parts(body) : typeof body === 'string' ? JSON.parse(body) : body,
			});
			const waiting = left.get(url);
			if (!waiting?.length) throw new Error(`Nothing was expected at ${url}.`);
			const answer = waiting.shift();
			if (answer instanceof Error) throw answer;
			if (answer instanceof Response) return answer;
			return new Response(JSON.stringify(answer), { headers: { 'content-type': 'application/json' } });
		});
	}
}

export const file = (text: string, type?: string): Response => new Response(new Uint8Array(Buffer.from(text)), type ? { headers: { 'content-type': type } } : undefined);
export const base64 = (text: string): string => Buffer.from(text).toString('base64');
export const model = (protocol: string, url: string, metadata: object = {}) =>
	({ id: 'model-1', name: 'Model One', type: 'text-to-video', url, provider: { id: 'maker', name: 'Maker' }, metadata: { protocol, ...metadata } }) as never;
