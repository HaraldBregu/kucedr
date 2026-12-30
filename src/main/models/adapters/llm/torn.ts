// All that fetch and the Anthropic SDK say when the connection closes inside a reply is one of these texts.
const TEXTS: readonly unknown[] = [
	'terminated',
	'request ended without sending any chunks',
	'stream ended without producing a Message with role=assistant',
];

export function torn(error: unknown): boolean {
	return error instanceof Error && TEXTS.includes(error.message);
}
