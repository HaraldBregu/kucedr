import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { Memory } from '../../../../../src/main/memory/service';
import { defaultState } from '../../../../../src/main/memory/defaults';
import { LlmModel } from '../../../../../src/main/models/adapters/llm/llm_model';
import { loadProviders } from '../../../../../src/main/models';
import type { MemoryDependencies, MemoryState, SourceSession } from '../../../../../src/main/memory/types';

interface Scenario {
	name: string;
	property: string;
	seed: string;
	turns: string[];
	keep?: string[][];
	absent?: string[];
	present?: string[];
	max?: [string, number][];
}

const key = process.env.KUCEDR_LIVE_MEMORY_KEY;
const providerId = process.env.KUCEDR_LIVE_MEMORY_PROVIDER;
const modelId = process.env.KUCEDR_LIVE_MEMORY_MODEL;
const live = key && providerId && modelId ? describe : describe.skip;
const scenarios: Scenario[] = JSON.parse(
	fs.readFileSync(path.join(__dirname, 'live.json'), 'utf8')
);
const THRESHOLD = 0.7;
const rows: string[][] = [];
let tokens = 0;

const words = (text: string): Set<string> =>
	new Set(text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);
const has = (fact: string, word: string): boolean => fact.toLowerCase().includes(word.toLowerCase());

function similar(facts: string[]): string[] {
	const pairs: string[] = [];
	for (let a = 0; a < facts.length; a++)
		for (let b = a + 1; b < facts.length; b++) {
			const left = words(facts[a]);
			const right = words(facts[b]);
			const shared = [...left].filter((word) => right.has(word)).length;
			const score = shared / (left.size + right.size - shared || 1);
			if (score >= THRESHOLD) pairs.push(`"${facts[a]}" ~ "${facts[b]}"`);
		}
	return pairs;
}

async function run(scenario: Scenario): Promise<string[]> {
	const catalogue = loadProviders().find((entry) => entry.id === providerId);
	const provider = {
		id: providerId!,
		name: catalogue?.name,
		apiKey: key!,
		baseURL: process.env.KUCEDR_LIVE_MEMORY_BASE_URL ?? catalogue?.baseUrl ?? '',
		...(catalogue?.authentication ? { authentication: catalogue.authentication } : {}),
	};
	const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-memory-live-'));
	const file = path.join(folder, 'MEMORY.md');
	fs.writeFileSync(file, scenario.seed);
	let state: MemoryState = {
		...defaultState(),
		initialized: true,
		config: { ...defaultState().config, providerId: providerId!, modelId: modelId! },
	};
	const session: SourceSession = {
		id: '11111111-1111-4111-8111-111111111111',
		route: { providerId: providerId!, modelId: modelId! },
		messages: [],
	};
	const model = new LlmModel();
	const dependencies: MemoryDependencies = {
		store: {
			load: () => structuredClone(state),
			save: (next) => {
				state = structuredClone(next);
			},
		},
		sources: async () => [structuredClone(session)],
		exists: async () => true,
		read: async () => fs.readFileSync(file, 'utf8'),
		write: async (markdown) => fs.writeFileSync(file, markdown),
		writeSession: async () => undefined,
		removeSession: async () => undefined,
		infer: async (config, systemPrompt, request, signal) => {
			const response = await model.generate({
				provider,
				model: config.modelId,
				options: config.modelOptions,
				maxTokens: 4096,
				signal,
				streaming: false,
				tools: [],
				messages: [
					{ role: 'system', content: systemPrompt },
					{ role: 'user', content: request },
				],
			});
			tokens += (response.usage?.inputTokens ?? 0) + (response.usage?.outputTokens ?? 0);
			return response.content;
		},
		local: () => false,
		validate: () => undefined,
	};
	const memory = new Memory(dependencies);
	try {
		for (const text of scenario.turns) {
			session.messages.push({ fingerprint: `turn-${session.messages.length}`, role: 'user', text });
			await memory.refresh();
		}
		const facts = (await memory.list()).filter((entry) => !entry.retiredAt).map((entry) => entry.fact);
		const failures: string[] = [];
		for (const group of scenario.keep ?? [])
			if (!facts.some((fact) => group.every((word) => has(fact, word))))
				failures.push(`no fact keeps ${group.join(' + ')}`);
		for (const word of scenario.present ?? [])
			if (!facts.some((fact) => has(fact, word))) failures.push(`"${word}" is missing`);
		for (const word of scenario.absent ?? [])
			if (facts.some((fact) => has(fact, word))) failures.push(`"${word}" is still stored`);
		for (const [word, limit] of scenario.max ?? [])
			if (facts.filter((fact) => has(fact, word)).length > limit)
				failures.push(`"${word}" is stored more than ${limit} time(s)`);
		for (const pair of similar(facts)) failures.push(`near-duplicate ${pair}`);
		return failures;
	} finally {
		fs.rmSync(folder, { recursive: true, force: true });
	}
}

live('memory generator with a live model', () => {
	jest.setTimeout(600_000);

	afterAll(() => {
		const width = Math.max(...rows.map((row) => row[0].length), 4);
		const lines = rows.map(
			(row) => `${row[0].padEnd(width)}  ${row[1].padEnd(9)}  ${row[2]}  ${row[3]}`
		);
		process.stdout.write(`\n${lines.join('\n')}\ntokens: ${tokens}\n`);
	});

	it.each(scenarios.map((scenario) => [scenario.name, scenario] as const))('%s', async (_name, scenario) => {
		const failures = await run(scenario);
		rows.push([scenario.name, scenario.property, failures.length ? 'FAIL' : 'PASS', failures.join('; ')]);
		expect(failures).toEqual([]);
	});
});

if (!key || !providerId || !modelId)
	it.skip('memory generator with a live model needs KUCEDR_LIVE_MEMORY_KEY, _PROVIDER and _MODEL', () => undefined);
