import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { authorizedPaths } from '../../../../../src/main/agent/permissions/access';
import { captureAccess } from '../../../../../src/main/agent/permissions/capture_access';
import { inlineFiles } from '../../../../../src/main/agent/tools/media/inline';
import { localFiles } from '../../../../../src/main/agent/tools/media/local';

let folder: string;
const at = (name: string): string => path.join(folder, name);

beforeEach(() => {
	folder = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-media-files-')));
	fs.writeFileSync(at('cat.PNG'), 'cat');
	fs.writeFileSync(at('voice.mp3'), 'voice');
	fs.writeFileSync(at('keys.txt'), 'secret');
});
afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

it('asks for every local file a media call would send, however deep it is', () => {
	expect(
		localFiles({ prompt: at('not-a-file.png'), image: { url: at('cat.PNG') }, list: [{ url: 'https://example.com/a.png' }, { audio: [{ url: at('voice.mp3') }] }, { url: 'data:image/png;base64,AA' }] })
	).toEqual([at('cat.PNG'), at('voice.mp3')]);
});

it('sends the allowed files as data and leaves the rest of the call alone', async () => {
	const input = { prompt: 'a cat', count: 2, image: { url: at('cat.PNG') }, list: [{ url: 'https://example.com/a.png' }, { url: at('voice.mp3') }] };
	await expect(authorizedPaths.run(captureAccess(localFiles(input)), () => inlineFiles(input))).resolves.toEqual({
		prompt: 'a cat',
		count: 2,
		image: { url: `data:image/png;base64,${Buffer.from('cat').toString('base64')}` },
		list: [{ url: 'https://example.com/a.png' }, { url: `data:audio/mpeg;base64,${Buffer.from('voice').toString('base64')}` }],
	});
});

it('sends no file that was not allowed or is no picture or sound', async () => {
	await expect(authorizedPaths.run(captureAccess([at('cat.PNG')]), () => inlineFiles({ url: at('voice.mp3') }))).rejects.toThrow('outside the approved operation');
	await expect(authorizedPaths.run(captureAccess([at('keys.txt')]), () => inlineFiles({ url: at('keys.txt') }))).rejects.toThrow('Unsupported media file type');
});
