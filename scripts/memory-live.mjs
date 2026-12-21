import childProcess from 'node:child_process';
import { readFile } from 'node:fs/promises';

const TEST = 'tests/unit/main/agent/memory/live.test.ts';
const ENV = ['KUCEDR_LIVE_MEMORY_KEY', 'KUCEDR_LIVE_MEMORY_PROVIDER', 'KUCEDR_LIVE_MEMORY_MODEL'];
const dry = process.argv.includes('--dry');
const scenarios = JSON.parse(await readFile(new URL('../tests/unit/main/agent/memory/live.json', import.meta.url), 'utf8'));

console.log(`Live memory check: ${scenarios.length} conversations through src/main/memory/generate.ts and the LlmModel adapter, temp memory folder per conversation.`);
for (const scenario of scenarios) {
	const checks = [
		...(scenario.keep ?? []).map((group) => `keeps ${group.join(' + ')}`),
		...(scenario.present ?? []).map((word) => `has ${word}`),
		...(scenario.absent ?? []).map((word) => `lacks ${word}`),
		...(scenario.max ?? []).map(([word, limit]) => `${word} at most ${limit}x`),
		'no near-duplicate pair',
	];
	console.log(`- ${scenario.name} [${scenario.property}]: ${scenario.turns.length} turn(s); ${checks.join(', ')}`);
}
console.log(`Env (key value never printed): ${ENV.map((name) => `${name}=${process.env[name] ? 'set' : 'missing'}`).join(' ')}; optional KUCEDR_LIVE_MEMORY_BASE_URL`);

if (dry) {
	console.log('Dry run: no model called.');
	process.exit(0);
}
const missing = ENV.filter((name) => !process.env[name]);
if (missing.length) {
	console.error(`Missing: ${missing.join(', ')}`);
	process.exit(1);
}
const child = childProcess.spawn('npx', ['jest', TEST], { stdio: 'inherit', env: process.env });
child.on('exit', (code) => process.exit(code ?? 1));
