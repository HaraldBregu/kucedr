import type { IncomingMessage } from 'node:http';
import { HOOK_MAX_BODY } from './tasks_limits';

export function hookBody(request: IncomingMessage, limit = HOOK_MAX_BODY): Promise<string> {
	return new Promise((resolve, reject) => {
		if (Number(request.headers['content-length'] ?? 0) > limit) return reject(413);
		const chunks: Buffer[] = [];
		let size = 0;
		request.on('data', (chunk: Buffer) => {
			size += chunk.length;
			if (size > limit) return reject(413);
			chunks.push(chunk);
		});
		request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
		request.on('error', () => reject(400));
	});
}
