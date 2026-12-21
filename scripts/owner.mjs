import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';

if (process.platform !== 'darwin') process.exit(0);

const out = 'resources/bin/owner';
mkdirSync('resources/bin', { recursive: true });
const parts = ['arm64', 'x86_64'].map((arch) => {
	const part = `${out}-${arch}`;
	execFileSync('swiftc', ['-O', '-target', `${arch}-apple-macos12`, 'scripts/owner.swift', '-o', part]);
	return part;
});
execFileSync('lipo', ['-create', '-output', out, ...parts]);
for (const part of parts) rmSync(part);
