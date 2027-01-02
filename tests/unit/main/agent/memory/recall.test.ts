import { recall } from '../../../../../src/main/memory/recall';

it('always recalls up to six unique core records plus relevant durable records', () => {
	const markdown = `# Memory
## Profile
- Lives in Rome.
- Builds Kucedr.
## Preferences
- Prefers concise answers.
- Uses dark mode.
- Fifth core record.
* Prefers concise answers.
## Projects
- Kucedr uses TypeScript.
- Unrelated Python project.
## Plans
- Plan the Kucedr release.
## Summaries
- Discussed Kucedr architecture.
`;
	const result = recall(markdown, 'Kucedr TypeScript release architecture');
	const lines = result.split('\n');
	expect(lines.slice(0, 5)).toEqual([
		'- Lives in Rome.',
		'- Builds Kucedr.',
		'- Prefers concise answers.',
		'- Uses dark mode.',
		'- Fifth core record.',
	]);
	expect(result).toContain('- Kucedr uses TypeScript.');
	expect(result).toContain('- Plan the Kucedr release.');
	expect(result).not.toContain('Unrelated Python');
	expect(new Set(lines).size).toBe(lines.length);
	expect(lines.length).toBeLessThanOrEqual(12);
	expect(result.length).toBeLessThanOrEqual(4000);
});

it('returns core records for an unrelated query and excludes headings and private records', () => {
	const result = recall(
		'# Memory\n## Profile\n- Prefers short replies.\n- Password is secret123.\n## Facts\n- Uses Rust.\n',
		'unrelated'
	);
	expect(result).toBe('- Prefers short replies.');
});

const store = [
	'## Profile',
	'- Lives in Rome. <!-- kucedr:created:2026-01-02T10:00:00.000Z -->',
	'## Facts',
	'- The invoice of March is paid. <!-- kucedr:source:chat --> <!-- kucedr:created:2026-04-01T10:00:00.000Z -->',
	'- The invoice of May is open. <!-- kucedr:created:2026-06-01T10:00:00.000Z -->',
	'- The invoice of June has no day.',
	'- The invoice password is tulip.',
	'- The invoice of April is late. <!-- kucedr:retired:2026-06-01T00:00:00.000Z --> <!-- kucedr:reason:expired -->',
].join('\n');

it('finds only the records that share words with the search, newest first, each with the day it was saved', () => {
	expect(recall(store, 'invoice', true).split('\n')).toEqual([
		'- The invoice of May is open. (saved 2026-06-01)',
		'- The invoice of March is paid. (saved 2026-04-01)',
		'- The invoice of June has no day.',
	]);
	expect(recall(store, 'where does he live', true)).toBe('- Lives in Rome. (saved 2026-01-02)');
	expect(recall(store, 'bicycle', true)).toBe('');
	expect(recall(store, 'what is that', true)).toBe('');
	expect(recall(store, 'invoice')).not.toContain('saved');
});

it('cuts a long search result at the end of a record', () => {
	const long = Array.from({ length: 12 }, (_, index) => `- invoice ${index} ${'x'.repeat(500)}end`).join('\n');
	const result = recall(long, 'invoice', true);
	expect(result.length).toBeLessThanOrEqual(4000);
	expect(result.split('\n').every((line) => line.endsWith('end'))).toBe(true);
	expect(result.split('\n').length).toBeGreaterThan(5);
});
