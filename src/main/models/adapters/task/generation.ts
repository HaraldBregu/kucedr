import { check } from '../check';
import { accessKeyToken } from '../jwt';
import { phrase } from '../../../phrase';

type Task = {
	id?: string;
	task_id?: string;
	status?: string;
	task_status?: string;
	message?: string;
	task_status_msg?: string;
	outputs?: Array<{ type?: string; url?: string }>;
	task_result?: {
		images?: Array<{ url?: string }>;
		audios?: Array<{ url_mp3?: string }>;
		videos?: Array<{ url?: string }>;
	};
};
type TaskResponse = { code?: number; message?: string; data?: Task | Task[] };

export async function generateTaskMedia(
	provider: { name: string; apiKey: string; baseURL: string },
	path: string,
	body: Record<string, unknown>,
	mediaType: 'image' | 'video' | 'audio',
	errors: { auth: new (message: string) => Error; request: new (message: string) => Error },
	signal?: AbortSignal
): Promise<{ base64: string; mimeType: string }> {
	if (!provider.apiKey) throw new errors.auth(phrase('apiKeyMissing', { provider: provider.name }));
	const baseURL = provider.baseURL;
	const [accessKey, secretKey] = provider.apiKey.split(':');
	let token = provider.apiKey;
	if (secretKey) token = accessKeyToken(accessKey, secretKey);
	const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
	let response = await fetch(`${baseURL}${path}`, {
		method: 'POST',
		headers,
		body: JSON.stringify(body),
		signal,
	});
	let id: string | undefined;
	for (let attempt = 0; attempt < 180; attempt++) {
		if (response.status === 401 || response.status === 403)
			throw new errors.auth(phrase('authFailed', { name: provider.name }));
		if (!response.ok)
			throw new errors.request(
				phrase('providerRequestFailed', { name: provider.name, status: response.status, value: await response.text() })
			);
		const data = (await response.json()) as TaskResponse;
		if (data.code)
			throw new errors.request(`${provider.name}: ${data.message ?? phrase('generationFailed')}`);
		const task = Array.isArray(data.data) ? data.data.find((item) => item.id === id) : data.data;
		id ??= task?.id ?? task?.task_id;
		if (!id) throw new errors.request(phrase('generationRefused', { name: provider.name }));
		const status = task?.status ?? task?.task_status;
		if (status === 'failed')
			throw new errors.request(
				`${provider.name}: ${task?.message ?? task?.task_status_msg ?? phrase('generationFailed')}`
			);
		if (status === 'succeeded' || status === 'succeed') {
			const url =
				task?.outputs?.find((output) => output.type === mediaType)?.url ??
				(mediaType === 'image'
					? task?.task_result?.images?.[0]?.url
					: mediaType === 'audio'
						? task?.task_result?.audios?.[0]?.url_mp3
						: task?.task_result?.videos?.[0]?.url);
			if (!url) throw new errors.request(phrase('noMediaType', { name: provider.name, mediaType }));
			const media = await check(url, { signal });
			if (!media.ok)
				throw new errors.request(
					phrase('mediaTypeNotDownloaded', { name: provider.name, mediaType, status: media.status })
				);
			return {
				base64: Buffer.from(await media.arrayBuffer()).toString('base64'),
				mimeType:
					media.headers.get('content-type') ??
					{ image: 'image/png', video: 'video/mp4', audio: 'audio/mpeg' }[mediaType],
			};
		}
		signal?.throwIfAborted();
		if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 5000));
		response = await check(
			`${baseURL}${path.startsWith('/v1/') ? `${path}/${encodeURIComponent(id)}` : `/tasks?task_ids=${encodeURIComponent(id)}`}`,
			{ headers, signal }
		);
	}
	throw new errors.request(phrase('generationTimedOut', { name: provider.name }));
}
