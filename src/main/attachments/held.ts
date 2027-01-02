export const held: {
	drafts?: Readonly<Record<string, readonly string[]>>;
	readonly anonymous: Map<number, Readonly<Record<string, readonly string[]>>>;
	readonly waiting: { readonly sessionId: string; readonly file: string }[];
} = { anonymous: new Map(), waiting: [] };
