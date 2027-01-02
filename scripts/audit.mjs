// Checks the dependencies against known advisories.
//   node scripts/audit.mjs            the gate: only what ships (the dependencies and the packages bundled into the
//                                     renderer); exits 1 when an advisory at or above the level in advisories.json is
//                                     not listed there as known
//   node scripts/audit.mjs --report   every dependency, nothing fails on what is found
// Either way it exits 2 when the audit could not run or its reply could not be read, so a network failure is never a pass.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundled } from './bundled.mjs';

const args = process.argv.slice(2);
const report = args.includes('--report');
const file = args.includes('--known')
	? args[args.indexOf('--known') + 1]
	: fileURLToPath(new URL('advisories.json', import.meta.url));
const { level, known } = JSON.parse(readFileSync(file, 'utf8'));
const LEVELS = ['info', 'low', 'moderate', 'high', 'critical'];

const folder = mkdtempSync(path.join(tmpdir(), 'kucedr-audit-'));
const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
for (const name of bundled) {
	manifest.dependencies[name] = manifest.devDependencies[name];
	delete manifest.devDependencies[name];
}
writeFileSync(path.join(folder, 'package.json'), JSON.stringify(manifest));
copyFileSync('package-lock.json', path.join(folder, 'package-lock.json'));
const npm = spawnSync(
	process.platform === 'win32' ? 'npm.cmd' : 'npm',
	['audit', '--json', '--package-lock-only', ...(report ? [] : ['--omit=dev'])],
	{ cwd: folder, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, shell: process.platform === 'win32' }
);
rmSync(folder, { recursive: true, force: true });
let reply;
try {
	reply = JSON.parse(npm.stdout);
} catch {
	reply = undefined;
}
if (!reply?.metadata?.vulnerabilities || reply.error) {
	console.error(
		`The dependency audit could not run: ${reply?.message || reply?.error?.summary || reply?.error?.code || npm.error?.message || (npm.stdout || npm.stderr || '').trim().slice(0, 500) || 'no reply'}`
	);
	process.exit(2);
}

const advisories = new Map();
for (const entry of Object.values(reply.vulnerabilities ?? {}))
	for (const via of entry.via ?? [])
		if (typeof via === 'object' && via.url)
			advisories.set(via.url.split('/').pop(), { package: via.name, severity: via.severity, title: via.title });

const counts = reply.metadata.vulnerabilities;
console.log(
	`Dependency audit, ${report ? 'all dependencies' : 'production dependencies'}: ` +
		LEVELS.slice(1)
			.reverse()
			.map((name) => `${counts[name] ?? 0} ${name}`)
			.join(', ')
);
const listed = new Set(known.map((entry) => entry.id));
const serious = [...advisories].filter(([, entry]) => LEVELS.indexOf(entry.severity) >= LEVELS.indexOf(level));
const fresh = serious.filter(([id]) => !listed.has(id));
for (const [id, entry] of serious)
	console.log(`  ${listed.has(id) ? 'known' : 'new  '} ${entry.severity.padEnd(8)} ${id}  ${entry.package}: ${entry.title}`);
const gone = [...listed].filter((id) => !advisories.has(id));
if (gone.length && !report)
	console.log(`No longer reported, so they can leave advisories.json: ${gone.join(', ')}`);
if (fresh.length && !report) {
	console.error(
		`${fresh.length} advisory(ies) at ${level} or above are not in scripts/advisories.json. Update the dependency, or add the advisory there once it is accepted.`
	);
	process.exit(1);
}
