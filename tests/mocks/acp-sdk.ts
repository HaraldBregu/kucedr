// @agentclientprotocol/sdk is pure ESM; this CJS stand-in lets main-process tests load
// modules that import it. Tests that exercise the ACP adapter mock it themselves.
export const PROTOCOL_VERSION = 1;
export const methods = {
	agent: {
		initialize: 'initialize',
		session: { new: 'session/new', load: 'session/load', prompt: 'session/prompt', cancel: 'session/cancel' },
	},
	client: { session: { requestPermission: 'session/request_permission', update: 'session/update' } },
};
export class RequestError extends Error {
	constructor(
		public code: number,
		message: string
	) {
		super(message);
	}
}
export function client(): never {
	throw new Error('ACP client is not available in tests.');
}
export function ndJsonStream(): never {
	throw new Error('ACP streams are not available in tests.');
}
