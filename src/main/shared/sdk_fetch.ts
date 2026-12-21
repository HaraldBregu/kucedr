export const sdkFetch: typeof fetch = (input, init) => {
	const headers = new Headers(init?.headers);
	for (const name of [...headers.keys()]) if (name.startsWith('x-stainless-')) headers.delete(name);
	return fetch(input, { ...init, headers });
};
