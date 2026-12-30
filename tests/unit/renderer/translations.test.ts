import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { ORDERED_AGENT_TOOL_GROUPS } from '../../../src/renderer/src/pages/settings/pages/assistant/tools/groups';

const root = path.resolve(__dirname, '../../..');
const files = ['main', 'menu', 'tray'];
const PLURAL = /_(zero|one|two|few|many|other)$/;

function flat(value: unknown, prefix = ''): Map<string, string> {
	const result = new Map<string, string>();
	for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
		const name = prefix ? `${prefix}.${key}` : key;
		if (typeof item === 'string') result.set(name, item);
		else for (const [inner, text] of flat(item, name)) result.set(inner, text);
	}
	return result;
}

const texts = (language: string, file: string): Map<string, string> =>
	flat(JSON.parse(readFileSync(path.join(root, 'resources/i18n', language, `${file}.json`), 'utf8')));
const bases = (map: Map<string, string>): string[] => [...new Set([...map.keys()].map((key) => key.replace(PLURAL, '')))].sort();
const values = (text: string): string[] => [...new Set(text.match(/\{\{[^}]+\}\}|\{[a-zA-Z]+\}/g) ?? [])].sort();

function sources(folder: string): string[] {
	return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
		const name = path.join(folder, entry.name);
		if (entry.isDirectory()) return sources(name);
		return /\.tsx?$/.test(entry.name) ? [name] : [];
	});
}

describe.each(files)('%s texts', (file) => {
	const en = texts('en', file);
	const it_ = texts('it', file);

	it('are the same keys in English and Italian', () => {
		const english = bases(en);
		const italian = bases(it_);
		expect(english.filter((key) => !italian.includes(key))).toEqual([]);
		expect(italian.filter((key) => !english.includes(key))).toEqual([]);
	});

	it('have a singular and a plural in both languages', () => {
		for (const map of [en, it_]) {
			const counted = [...new Set([...map.keys()].filter((key) => PLURAL.test(key)).map((key) => key.replace(PLURAL, '')))];
			expect(counted.filter((key) => !map.has(`${key}_one`) || !map.has(`${key}_other`))).toEqual([]);
		}
	});

	it('fill in the same values in Italian as in English', () => {
		const wrong = [...en].filter(([key, text]) => {
			const translated = it_.get(key);
			return translated !== undefined && !PLURAL.test(key) && values(translated).join() !== values(text).join();
		});
		expect(wrong.map(([key]) => key)).toEqual([]);
	});

	it('are never empty', () => {
		expect([...en, ...it_].filter(([, text]) => !text.trim()).map(([key]) => key)).toEqual([]);
	});
});

describe('keys the app names', () => {
	const en = files.flatMap((file) => bases(texts('en', file)));
	const known = new Set(en);
	const groups = new Set(en.flatMap((key) => key.split('.').map((_, index, parts) => parts.slice(0, index).join('.'))));
	const tops = new Set(en.map((key) => key.split('.')[0]));
	const missing = (pattern: RegExp, found: (key: string) => boolean): Record<string, string> => {
		const result: Record<string, string> = {};
		for (const file of sources(path.join(root, 'src/renderer/src')))
			for (const [, key] of readFileSync(file, 'utf8').matchAll(pattern))
				if (tops.has(key.split('.')[0]) && !found(key)) result[key] = path.relative(root, file);
		return result;
	};

	it('have a text', () => {
		expect(missing(/['"`]([A-Za-z][\w-]*(?:\.[\w-]+)+)['"`]/g, (key) => known.has(key) || groups.has(key))).toEqual({});
	});

	it('have a group of texts when their end is worked out', () => {
		expect(missing(/`([A-Za-z][\w-]*(?:\.[\w-]+)+)\.\$\{/g, (key) => groups.has(key))).toEqual({});
	});
});

it('names and describes every built-in tool in both languages', () => {
	for (const language of ['en', 'it']) {
		const known = texts(language, 'main');
		const tools = ORDERED_AGENT_TOOL_GROUPS.flatMap((group) => group.tools);
		expect(tools.length).toBeGreaterThan(10);
		expect(tools.filter(([name]) => !known.has(`agentTools.names.${name}`)).map(([name]) => `${language}: ${name}`)).toEqual([]);
		expect(tools.filter(([, id]) => !known.has(`agentTools.descriptions.${id}`)).map(([, id]) => `${language}: ${id}`)).toEqual([]);
	}
});
