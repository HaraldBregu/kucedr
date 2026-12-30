import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import http, { type IncomingMessage } from 'node:http';
import https from 'node:https';
import { connect, type AddressInfo, type Socket } from 'node:net';
import { pipeline } from 'node:stream';
import { local } from '../../shield/local';
import { pinned } from './pinned';

// The runtime looks a name up again after `egress` judged it, so it dials through here: one lookup, judged and used.
export async function openProxy(): Promise<{ url: string; close: () => void }> {
	const token = randomBytes(32).toString('hex');
	const credential = `Basic ${Buffer.from(`kucedr:${token}`).toString('base64')}`;
	const admitted = (req: IncomingMessage, address: string): URL | undefined => {
		const url = req.headers['proxy-authorization'] === credential ? URL.parse(address) : null;
		return url && /^https?:$/.test(url.protocol) && !local(url.hostname) ? url : undefined;
	};
	const server = http.createServer((req, res) => {
		res.on('error', () => undefined);
		const url = admitted(req, req.url ?? '');
		if (!url) {
			res.writeHead(403).end();
			return;
		}
		const headers = { ...req.headers };
		delete headers['proxy-authorization'];
		delete headers.connection;
		delete headers.trailer;
		const upstream = (url.protocol === 'https:' ? https : http).request(
			url,
			{ method: req.method, headers, lookup: pinned, agent: false },
			(reply) => {
				const status = reply.statusCode ?? 0;
				delete reply.headers.trailer;
				res.writeHead(status < 100 ? 502 : status, reply.headers);
				pipeline(reply, res, () => undefined);
			}
		);
		upstream.on('error', () => {
			if (res.headersSent) res.destroy();
			else res.writeHead(502).end();
		});
		res.on('close', () => upstream.destroy());
		req.pipe(upstream);
	});
	server.on('connect', (req, stream, head) => {
		const socket = stream as Socket;
		socket.on('error', () => undefined);
		const url = admitted(req, `http://${req.url}`);
		if (!url) {
			socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
			return;
		}
		const upstream = connect({
			host: url.hostname.replace(/^\[(.*)\]$/, '$1'),
			port: Number(url.port || 80),
			lookup: pinned,
		});
		upstream.once('connect', () => {
			socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
			upstream.write(head);
			upstream.pipe(socket).pipe(upstream);
		});
		upstream.on('error', () => socket.destroy());
		upstream.on('close', () => socket.destroySoon());
		socket.on('close', () => upstream.destroy());
	});
	server.listen(0, '127.0.0.1');
	await once(server, 'listening');
	server.on('error', () => undefined);
	return {
		url: `http://kucedr:${token}@127.0.0.1:${(server.address() as AddressInfo).port}`,
		close: () => {
			server.close();
			server.closeAllConnections();
		},
	};
}
