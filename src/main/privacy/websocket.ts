import http from 'node:http';
import https from 'node:https';
import WebSocket from 'ws';
import { privacyTransport } from './installed';

const HANDSHAKE_TIMEOUT_MS = 15_000;

export function privacyWebSocket(url: string | URL, options?: WebSocket.ClientOptions): WebSocket {
	const limited = { handshakeTimeout: HANDSHAKE_TIMEOUT_MS, ...options };
	if (!privacyTransport.installed) return new WebSocket(url, limited);
	const { protocol } = new URL(url);
	const agent = protocol === 'wss:' || protocol === 'https:' ? https.globalAgent : http.globalAgent;
	return new WebSocket(url, { ...limited, agent });
}
