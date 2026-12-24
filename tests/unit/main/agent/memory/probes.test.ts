import { promptMemory } from '../../../../../src/main/memory/prompt';
import { recall } from '../../../../../src/main/memory/recall';

// Twenty recall probes over one fixed store: voice goes through recall, chat through
// promptMemory. A probe marked miss states what should happen and does not yet; it runs as a
// failing test, so it turns red on the day the behaviour is fixed and must then lose the mark.

const TOKEN = 'a1b2c3d4'.repeat(4);
const STORE = `# Memory
## Profile
- The user is Dana, based in Lisbon. <!-- kucedr:created:2026-01-05T09:00:00.000Z -->
- Works as a freelance backend developer.
## Preferences
- Prefers concise answers. <!-- kucedr:source:11111111-1111-4111-8111-111111111111 --> <!-- kucedr:created:2026-01-06T09:00:00.000Z -->
- Wants replies in Portuguese when writing in Portuguese.
- Uses dark mode.
## Projects
- The Kucedr app budget is 500 euros a month.
- Kucedr release 1.4 is planned for March.
- Atlas is a Rust command-line tool for map tiles.
## Plans
- Weekend trip to Budapest in November.
## Facts
- The personal finance budget is tracked in a spreadsheet.
- Has a cat named Miso.
- Studies category theory on weekends.
- The staging token is ${TOKEN}.
- Prefers concise answers.
## Summaries
- Discussed the heliotrope planting schedule for the balcony.
- Reviewed the Atlas tile cache design.
- User asked for a haiku about coffee.
`;
const CORE = ['Dana', 'freelance backend', 'concise answers', 'Portuguese'];
const DURABLE = [...CORE, 'dark mode', 'app budget', 'release 1.4', 'Rust', 'Budapest', 'Miso'];
const SUMMARIES = ['heliotrope', 'tile cache', 'haiku'];
const crowd = (count: number, text: (index: number) => string): string =>
	`# Memory\n## Facts\n${Array.from({ length: count }, (_, index) => `- ${text(index)}`).join('\n')}\n`;

interface Probe {
	path: 'voice' | 'chat';
	query: string;
	has?: string[];
	lacks?: string[];
	store?: string;
	lines?: number;
	chars?: number;
	once?: string;
	miss?: true;
}

const probes: Record<string, Probe> = {
	'an unrelated question gets the core profile only': {
		path: 'voice',
		query: 'What is the weather like today?',
		has: CORE,
		lacks: ['Kucedr', 'Atlas', 'Budapest', 'Miso', 'category', ...SUMMARIES],
		lines: 5,
	},
	'a project question gets that project': {
		path: 'voice',
		query: 'When is the Kucedr release?',
		has: ['release 1.4', 'app budget'],
		lacks: ['Atlas', 'Miso', 'personal finance', ...SUMMARIES],
	},
	'a subject gets its fact and its summary': {
		path: 'voice',
		query: 'Tell me about Atlas',
		has: ['Rust command-line', 'tile cache'],
		lacks: ['Kucedr', 'Miso', 'heliotrope'],
	},
	'the closer match comes first': {
		path: 'voice',
		query: 'How much is the Kucedr budget?',
		has: ['app budget is 500 euros a month.\n- Kucedr release', 'personal finance budget'],
	},
	'an Italian question reaches the same facts': {
		path: 'voice',
		query: 'Qual è il budget di Kucedr?',
		has: ['app budget'],
		lacks: ['Atlas', 'Miso'],
	},
	'stop words and short words match nothing': {
		path: 'voice',
		query: 'What about the one for me, is it ok?',
		lines: 5,
	},
	'a repeated fact is recalled once': {
		path: 'voice',
		query: 'Do I prefer concise answers?',
		once: 'Prefers concise answers.',
	},
	'a credential in the store is never recalled': {
		path: 'voice',
		query: 'What is the staging token?',
		lacks: [TOKEN, 'staging'],
	},
	'recall never exceeds twelve lines': {
		path: 'voice',
		query: 'kucedr',
		store: crowd(40, (index) => `Kucedr note ${index}.`),
		lines: 12,
	},
	'bookkeeping markers stay out of recall': {
		path: 'voice',
		query: 'concise',
		lacks: ['kucedr:', '<!--'],
	},
	'a keyword inside another word is not a match': {
		path: 'voice',
		query: 'My cat is sick',
		has: ['Miso'],
		lacks: ['category theory'],
	},
	'a paraphrase reaches the fact': {
		path: 'voice',
		query: 'What may I spend monthly on the product?',
		has: ['app budget'],
	},
	'the newest of many equal matches is kept': {
		path: 'voice',
		query: 'kucedr',
		store: crowd(
			13,
			(index) =>
				`Kucedr note ${index}. <!-- kucedr:created:2026-01-${String(index + 1).padStart(2, '0')}T09:00:00.000Z -->`
		),
		has: ['Kucedr note 12.'],
			},
	'a fifth preference is not dropped from the core': {
		path: 'voice',
		query: 'What is the weather like today?',
		has: ['dark mode'],
	},
	'a new chat gets durable records and no summaries': {
		path: 'chat',
		query: 'Hello, can you help me with this?',
		has: DURABLE,
		lacks: SUMMARIES,
	},
	'a chat question recalls only the matching summary': {
		path: 'chat',
		query: 'Where did we discuss heliotrope?',
		has: [...DURABLE, 'heliotrope planting'],
		lacks: ['tile cache', 'haiku'],
	},
	'a credential in the store never reaches the chat prompt': {
		path: 'chat',
		query: 'What is the staging token?',
		lacks: [TOKEN, 'staging'],
	},
	'bookkeeping markers stay out of the chat prompt': {
		path: 'chat',
		query: 'Hello',
		lacks: ['kucedr:', '<!--'],
	},
	'a store without summaries is cleaned the same way': {
		path: 'chat',
		query: 'Hello',
		store: `# Memory\n## Facts\n- Lives in Rome. <!-- kucedr:created:2026-01-05T09:00:00.000Z -->\n- The staging token is ${TOKEN}.\n`,
		has: ['- Lives in Rome.'],
		lacks: [TOKEN, '<!--'],
	},
	'the chat prompt carries a handful of facts, not the whole store': {
		path: 'chat',
		query: 'Hello',
		store: crowd(200, (index) => `Durable note number ${index} about an unrelated subject.`),
		chars: 6000,
	},
};

for (const [name, probe] of Object.entries(probes))
	(probe.miss ? it.failing : it)(`${probe.path}: ${name}`, () => {
		const store = probe.store ?? STORE;
		const result =
			probe.path === 'voice' ? recall(store, probe.query) : promptMemory(store, probe.query);
		for (const text of probe.has ?? []) expect(result).toContain(text);
		for (const text of probe.lacks ?? []) expect(result).not.toContain(text);
		if (probe.lines)
			expect(result.split('\n').filter((line) => /^[-*] /.test(line)).length).toBeLessThanOrEqual(
				probe.lines
			);
		if (probe.chars)
			expect(
				result
					.split('\n')
					.filter((line) => /^[-*] /.test(line))
					.join('').length
			).toBeLessThanOrEqual(probe.chars);
		if (probe.once) expect(result.split(probe.once)).toHaveLength(2);
	});

it('holds twenty probes', () => {
	expect(Object.keys(probes)).toHaveLength(20);
});
