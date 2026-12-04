import { createHash, randomUUID } from 'node:crypto';
import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream } from 'node:stream/web';
import { acpAgent } from '../../../../../../src/main/coding/host/acp';
import { which } from '../../../../../../src/main/coding/harness/which';
import type { AgentModule } from '../../../../../../src/main/coding/host/protocol';

// Oh My Pi needs Bun, so it runs as the standalone omp from its GitHub release, checked against the
// release's SHA-256 sums kept here rather than fetched next to the download.
const VERSION = '19.4.3';
const SHA256: Record<string, string> = {
	'omp-darwin-arm64': 'a2ed6dedfee33a6d35e56218eeca05f23c226658d6f6da0356ee13a56eaae7be',
	'omp-darwin-x64': 'de65650ec0e09dac9d0f5ec048da5a5f3e87ce9fb1f3883f50cc8ae7cb73b9d6',
	'omp-linux-arm64': 'dde2d414abe6c126945ad2d8fe7c453563f672eeef2b6c837d8af0f8655a4a5c',
	'omp-linux-x64': 'ea713a087e5627cc4aecfba4385e6a47c8f428df85cf1ba61a8ec103e2f7388d',
	'omp-windows-arm64.exe': '16c050a1d4bb2a0fe66cb7d9a80fc5727da6ba0340fb88ea4086a2815b51606b',
	'omp-windows-x64.exe': '490cadd6875cf27a35e9013649d95c155aacd6d5c3a653cd1297d6262c64d986',
};

// An omp the user installed, or the release build, downloaded once into Kucedr's data.
// ponytail: glibc builds only on Linux; add the musl assets if Alpine users need them.
const install = async (home: string): Promise<string> => {
	const installed = which('omp', process.env as Record<string, string>);
	if (installed) return installed;
	const windows = process.platform === 'win32';
	const asset = `omp-${windows ? 'windows' : process.platform}-${process.arch}${windows ? '.exe' : ''}`;
	const expected = SHA256[asset];
	if (!expected) throw new Error(`Oh My Pi has no build for ${process.platform}-${process.arch}.`);
	const file = path.join(home, 'bin', `omp-${VERSION}${windows ? '.exe' : ''}`);
	if (existsSync(file)) return file;
	const response = await fetch(`https://github.com/can1357/oh-my-pi/releases/download/v${VERSION}/${asset}`);
	if (!response.ok || !response.body) throw new Error(`Could not download Oh My Pi (${response.status}).`);
	await mkdir(path.dirname(file), { recursive: true });
	const partial = `${file}.${randomUUID()}.part`;
	const hash = createHash('sha256');
	try {
		await pipeline(
			Readable.fromWeb(response.body as ReadableStream<Uint8Array>),
			new Transform({
				transform(chunk: Buffer, _encoding, done) {
					hash.update(chunk);
					done(null, chunk);
				},
			}),
			createWriteStream(partial, { mode: 0o755 })
		);
		if (hash.digest('hex') !== expected) throw new Error('The Oh My Pi download does not match its checksum.');
		await rename(partial, file);
	} finally {
		await rm(partial, { force: true });
	}
	return file;
};

const agent = async (home: string): Promise<AgentModule> =>
	acpAgent({ name: 'Oh My Pi', command: await install(home), args: ['acp'], install: 'https://omp.sh' });

export default {
	run: async (run, io) => (await agent(run.home)).run(run, io),
	check: async (home) => (await agent(home)).check?.(home),
	catalog: async (home) => (await agent(home)).catalog!(home),
} satisfies AgentModule;
