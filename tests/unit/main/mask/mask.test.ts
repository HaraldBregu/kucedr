import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const data = mkdtempSync(path.join(os.tmpdir(), 'kucedr-mask-'));
process.env.KUCEDR_E2E_DATA_ROOT = data;
jest.mock('electron-store', () => jest.requireActual('../shared/conf'));

import { blank } from '../../../../src/main/mask/blank';
import { hidden } from '../../../../src/main/mask/hidden';
import { mask } from '../../../../src/main/mask/mask';
import { restore } from '../../../../src/main/mask/restore';
import { sent } from '../../../../src/main/mask/sent';
import { session } from '../../../../src/main/mask/session';
import { getMask, maskFile, setMask } from '../../../../src/main/mask/settings';
import { spoken } from '../../../../src/main/mask/spoken';
import { voice } from '../../../../src/main/mask/voice';
import type { LlmStreamRequest } from '../../../../src/main/models/adapters/llm/llm_types';
import { setLanguage, setProvider } from '../../../../src/main/settings_store';

const settings = { personal: true, terms: [] as string[] };
const hide = (text: string, terms: string[] = [], personal = true): string => session({ personal, terms }).hide(text);
const token = (prefix: string, length = 36): string => prefix + 'a1B2'.repeat(length).slice(0, length);
const lines = 'QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo='.repeat(2);
const begin = (kind: string): string => ['-----BEGIN ', '-----'].join(kind);
const end = (kind: string): string => ['-----END ', '-----'].join(kind);
const block = (kind: string): string => `${begin(kind)}\n${lines}\n${end(kind)}`;

beforeEach(() => setMask(settings));
afterAll(() => rmSync(data, { recursive: true, force: true }));

it.each([
	['an email address', 'mario.rossi+news@example.co.uk', 'EMAIL'],
	['a phone number', '+39 333 123 4567', 'PHONE'],
	['a local phone number', '333 1234567', 'PHONE'],
	['a landline number', '06 1234 5678', 'PHONE'],
	['an IBAN', 'GB82 WEST 1234 5698 7654 32', 'IBAN'],
	['an IBAN without spaces', 'DE89370400440532013000', 'IBAN'],
	['an IBAN in lower case', 'it60x0542811101000000123456', 'IBAN'],
	['an IBAN with dashes', 'DE89-3704-0044-0532-0130-00', 'IBAN'],
	['a card number', '4111 1111 1111 1111', 'CARD'],
	['a tax code', 'RSSMRA85T10A562S', 'TAX_ID'],
])('hides %s and nothing around it', (_name, value, kind) => {
	expect(hide(`Send it to ${value}, please.`)).toBe(`Send it to [${kind}_1], please.`);
	expect(hide(`Send it to ${value}, please.`, [], false)).toBe(`Send it to ${value}, please.`);
});

it.each([
	['an OpenAI key', token('sk-')],
	['a GitHub token', token('ghp_')],
	['a GitLab token', token('glpat-')],
	['a Hugging Face token', token('hf_')],
	['an npm token', token('npm_')],
	['an xAI key', token('xai-')],
	['a Google key', token('AIza', 35)],
	['a Stripe key', token('sk_live_')],
	['a Slack token', token('xoxb-')],
	['an AWS key id', 'AKIA' + 'A1B2'.repeat(4)],
	['a JSON web token', `eyJ${'a1B2'.repeat(4)}.${'a1B2'.repeat(4)}.${'a1B2'.repeat(4)}`],
	['a private key', block('RSA PRIVATE KEY')],
	['a PGP private key', block('PGP PRIVATE KEY BLOCK')],
	['a private key without its end', `${begin('RSA PRIVATE KEY')}\n${lines}`],
	['a private key without its start', `${lines}\n${end('RSA PRIVATE KEY')}`],
	['a PuTTY key', `PuTTY-User-Key-File-3: ssh-rsa\nPrivate-Lines: 1\n${lines}\nPrivate-MAC: 0a1b2c`],
])('hides %s also with personal details left visible', (_name, value) => {
	expect(hide(`before ${value} after`, [], false)).toBe('before [SECRET_1] after');
});

it.each([
	['a password', 'password: hunter2hunter2', 'password: [SECRET_1]'],
	['a password in JSON', '{"password":"hunter2hunter2"}', '{"password":"[SECRET_1]"}'],
	['a password in an address', 'postgres://app:hunter2hunter@db.local/app', 'postgres://app:[SECRET_1]@db.local/app'],
	['a secret in a settings file', 'SECRET_KEY_BASE=abc123abc123', 'SECRET_KEY_BASE=[SECRET_1]'],
	['an AWS secret key', `aws_secret_access_key = ${'aB3+'.repeat(10)}`, 'aws_secret_access_key = [SECRET_1]'],
])('hides the value of %s and leaves its label', (_name, text, expected) => {
	expect(hide(text, [], false)).toBe(expected);
});

it.each([
	'Version 10.20.30.40 came out on 2026-12-30 at 14:05:59.',
	'password: required',
	'const apiKey = process.env.API_KEY',
	'commit 3f786850e387550fdab836ed7e6dc881de23001b',
	'icon@2x.png and photo@3x.jpg',
	'The order number is 1234567890123456.',
	'The order number is 4111 1111 1111 1112.',
	'It costs 1234.50 for 100000 tokens.',
	'The case number is 333 12345678.',
	'P.IVA 12345678904',
])('leaves ordinary text as it is: %s', (text) => {
	expect(hide(text)).toBe(text);
});

it('hides a VAT number and leaves its label', () => {
	expect(hide('Rossi Srl, P.IVA 12345678903')).toBe('Rossi Srl, P.IVA [TAX_ID_1]');
});

it('hides two private keys in one text that is cut inside the first', () => {
	expect(hide(`${begin('RSA PRIVATE KEY')}\n${lines}\nand\n${block('PRIVATE KEY')}`, [], false)).toBe('[SECRET_1]\nand\n[SECRET_2]');
});

it('hides a value it has seen as a password also where nothing says so', () => {
	hide('password: s3cretWord99');

	expect(hide('Try s3cretWord99 on the other server.')).toBe('Try [SECRET_1] on the other server.');
});

it('hides the terms of the user as whole words in any case, and as they stand in JSON and in an address', () => {
	const terms = ['Anna Rossi', 'Via Roma 1', 'C:\\Users\\anna'];

	expect(hide('ANNA ROSSI and Anna Rossi live in Via Roma 1, not Via Roma 12.', terms)).toBe(
		'[TERM_1] and [TERM_2] live in [TERM_3], not Via Roma 12.'
	);
	expect(hide('Joanna Rossini', terms)).toBe('Joanna Rossini');
	expect(hide('Anna Rossi: https://example.com/?q=Anna%20Rossi&r=Anna+Rossi', terms)).toBe(
		'[TERM_1]: https://example.com/?q=[TERM_1]&r=[TERM_1]'
	);
	expect(hide(JSON.stringify({ path: 'C:\\Users\\anna\\notes.md' }), terms)).toBe('{"path":"[TERM_1]\\\\notes.md"}');
});

it('hides a key saved in the app whatever it looks like', () => {
	setProvider({ id: 'acme', name: 'Acme', apiKey: 'plain-looking-provider-key', baseUrl: 'https://acme.example' });

	expect(hide('curl -H plain-looking-provider-key', [], false)).toBe('curl -H [SECRET_1]');
});

it('gives one value one name everywhere in a request and leaves pictures alone', () => {
	const image = { type: 'image' as const, mimeType: 'image/png', base64: 'anna@example.com' };
	const request = {
		model: 'model',
		system: 'The user is anna@example.com.',
		messages: [
			{ role: 'user', content: 'Write to bob@example.com' },
			{ role: 'user', content: [{ type: 'text', text: 'and anna@example.com' }, image] },
			{
				role: 'assistant',
				content: [
					{ type: 'text', text: 'Done: bob@example.com' },
					{ type: 'tool_use', toolUseId: '1', toolName: 'mail', toolArgs: { to: ['bob@example.com'], n: 1 } },
				],
			},
			{ role: 'tool', toolUseId: '1', content: [{ type: 'text', text: 'sent to bob@example.com, carl@example.com' }, image] },
		],
		tools: [],
	} as unknown as LlmStreamRequest;

	const { request: masked, values } = mask(request);

	expect(masked.system).toBe('The user is [EMAIL_1].');
	expect(masked.messages).toEqual([
		{ role: 'user', content: 'Write to [EMAIL_2]' },
		{ role: 'user', content: [{ type: 'text', text: 'and [EMAIL_1]' }, image] },
		{
			role: 'assistant',
			content: [
				{ type: 'text', text: 'Done: [EMAIL_2]' },
				{ type: 'tool_use', toolUseId: '1', toolName: 'mail', toolArgs: { to: ['[EMAIL_2]'], n: 1 } },
			],
		},
		{ role: 'tool', toolUseId: '1', content: [{ type: 'text', text: 'sent to [EMAIL_2], [EMAIL_3]' }, image] },
	]);
	expect([...values]).toEqual([
		['[EMAIL_1]', 'anna@example.com'],
		['[EMAIL_2]', 'bob@example.com'],
		['[EMAIL_3]', 'carl@example.com'],
	]);
	expect(request.system).toBe('The user is anna@example.com.');
});

it('puts the values back in a reply cut anywhere', () => {
	const values = new Map([
		['[EMAIL_1]', 'anna@example.com'],
		['[EMAIL_12]', 'bob@example.com'],
	]);
	const text = 'To [EMAIL_1] and [EMAIL_12], not [EMAIL_3] or [x].';
	for (let size = 1; size <= text.length; size++) {
		const restorer = restore(values);
		let reply = '';
		for (let at = 0; at < text.length; at += size) reply += restorer.push(text.slice(at, at + size));
		expect(reply + restorer.flush()).toBe('To anna@example.com and bob@example.com, not [EMAIL_3] or [x].');
	}
});

it('keeps tool arguments valid JSON when a value holds quotes and line breaks', () => {
	const value = 'line "one"\nline \\two';
	const restorer = restore(new Map([['[SECRET_1]', value]]), true);

	const json = restorer.push('{"text":"a [SECR') + restorer.push('ET_1] b"}') + restorer.flush();

	expect(JSON.parse(json)).toEqual({ text: `a ${value} b` });
});

it('tells which kinds of hidden values a tool call got back', () => {
	expect(sent({ to: '[EMAIL_1]', body: 'Hi [EMAIL_2], code [SECRET_1]' }, { to: 'anna@example.com', body: 'Hi [EMAIL_2], code x' })).toEqual([
		'EMAIL',
		'SECRET',
	]);
	expect(sent({ body: 'Use [EMAIL_1] literally' }, { body: 'Use [EMAIL_1] literally' })).toEqual([]);
});

it('names only the kind of a value in text that is turned into a vector', () => {
	expect(blank('anna@example.com wrote to bob@example.com')).toBe('[EMAIL] wrote to [EMAIL]');
});

it('lists the values of a message that the model will not see, once each', () => {
	setMask({ personal: true, terms: ['Anna'] });

	expect(hidden('Anna: anna.r@example.com, anna.r@example.com')).toEqual([
		{ kind: 'TERM', value: 'Anna' },
		{ kind: 'TERM', value: 'anna' },
		{ kind: 'EMAIL', value: 'anna.r@example.com' },
	]);
	expect(() => hidden(7 as never)).toThrow('Invalid text');
});

it('refuses terms that are empty or too long and keeps the saved ones', () => {
	setMask({ personal: false, terms: [' Anna ', 'Anna', 'Bob'] });

	expect(() => setMask({ personal: true, terms: ['ok', '  '] })).toThrow();
	expect(() => setMask({ personal: true, terms: ['x'.repeat(201)] })).toThrow('200');
	expect(() => setMask({ personal: 'yes', terms: [] } as never)).toThrow('Invalid');

	expect(getMask()).toEqual({ personal: false, terms: ['Anna', 'Bob'] });
	expect(JSON.parse(readFileSync(maskFile, 'utf8'))).toEqual({ personal: false, terms: ['Anna', 'Bob'] });
});

it('hides personal details and the home folder before anything was chosen', () => {
	rmSync(maskFile, { force: true });
	jest.isolateModules(() => {
		const fresh = jest.requireActual<typeof import('../../../../src/main/mask/settings')>('../../../../src/main/mask/settings');
		expect(fresh.getMask()).toEqual({ personal: true, terms: [os.homedir()] });
	});
});

it('sends nothing while the list of what to hide cannot be read', () => {
	mkdirSync(path.dirname(maskFile), { recursive: true });
	writeFileSync(maskFile, '{"terms":["Anna"');
	jest.isolateModules(() => {
		const fresh = jest.requireActual<typeof import('../../../../src/main/mask/mask')>('../../../../src/main/mask/mask');
		const { setMask: save } = jest.requireActual<typeof import('../../../../src/main/mask/settings')>('../../../../src/main/mask/settings');
		expect(() => fresh.mask({ model: 'm', system: '', messages: [], tools: [] } as never)).toThrow(maskFile);
		expect(() => save({ personal: true, terms: [] })).toThrow(maskFile);
	});
	expect(readFileSync(maskFile, 'utf8')).toBe('{"terms":["Anna"');
});

it('says what is hidden instead of reading it aloud', () => {
	setMask({ personal: true, terms: ['Anna Rossi'] });

	const text = spoken('**Anna Rossi** ([anna@example.com](mailto:anna@example.com)) has the password: `hunter2hunter2`, see [TODO_1].');

	expect(text).not.toMatch(/anna|rossi|hunter2/i);
	expect(text).toContain('email 1');
	expect(text).toContain('secret 1');
	expect(text).toContain('[TODO_1]');
	setLanguage('it');
	expect(spoken('anna@example.com')).not.toContain('anna');
	setLanguage('en');
});

describe('a voice conversation', () => {
	const start = async () => {
		const events: unknown[] = [];
		let receive: (event: never) => void = () => undefined;
		const connection = { appendAudio: jest.fn(), interrupt: jest.fn(), say: jest.fn(), addToolResult: jest.fn(), stop: jest.fn() };
		const connect = jest.fn(async (_request: unknown, emit: typeof receive) => {
			receive = emit;
			return connection;
		});
		const wrapped = await voice({ connect } as never).connect(
			{
				instructions: 'Help anna@example.com.',
				history: [{ role: 'user', text: 'I am bob@example.com' }],
				contextForTurn: async (transcript: string) => `${transcript}: carl@example.com`,
			} as never,
			(event) => events.push(event),
			new AbortController().signal
		);
		return { connection, wrapped, events, receive: (event: unknown) => receive(event as never), request: connect.mock.calls[0][0] as never };
	};

	it('sends the texts of a session with their values hidden', async () => {
		const { request, wrapped, connection } = await start();
		const { instructions, history, contextForTurn } = request as {
			instructions: string;
			history: unknown;
			contextForTurn(transcript: string): Promise<string>;
		};

		expect(instructions).toMatch(/Help \[EMAIL_1\]\.$/);
		expect(history).toEqual([{ role: 'user', text: 'I am [EMAIL_2]' }]);
		expect(await contextForTurn('bob@example.com')).toBe('[EMAIL_2]: [EMAIL_3]');
		wrapped.addToolResult('call', 'found anna@example.com and dora@example.com');
		expect(connection.addToolResult).toHaveBeenCalledWith('call', 'found [EMAIL_1] and [EMAIL_4]');
		wrapped.say?.('Call bob@example.com');
		expect(connection.say).toHaveBeenCalledWith('Call [EMAIL_2]');
	});

	it('puts the values back in what is shown and in what a tool gets', async () => {
		const { events, receive } = await start();

		receive({ type: 'assistant_transcript_delta', itemId: 'a', responseId: 'r', delta: 'Mail [EMA' });
		receive({ type: 'assistant_transcript_delta', itemId: 'a', responseId: 'r', delta: 'IL_1] now [' });
		receive({ type: 'assistant_transcript_final', itemId: 'a', responseId: 'r', transcript: 'Mail [EMAIL_1] now [' });
		receive({ type: 'tool_call_args_delta', callId: 'c', delta: '{"to":"[EMA' });
		receive({ type: 'tool_call_args_delta', callId: 'c', delta: 'IL_2]"}' });
		receive({ type: 'tool_call', callId: 'c', name: 'mail', arguments: '{"to":"[EMAIL_2]"}' });
		receive({ type: 'speech_started' });

		expect(events).toEqual([
			{ type: 'assistant_transcript_delta', itemId: 'a', responseId: 'r', delta: 'Mail ' },
			{ type: 'assistant_transcript_delta', itemId: 'a', responseId: 'r', delta: 'anna@example.com now ' },
			{ type: 'assistant_transcript_delta', itemId: 'a', responseId: 'r', delta: '[' },
			{ type: 'assistant_transcript_final', itemId: 'a', responseId: 'r', transcript: 'Mail anna@example.com now [' },
			{ type: 'tool_call_args_delta', callId: 'c', delta: '{"to":"' },
			{ type: 'tool_call_args_delta', callId: 'c', delta: 'bob@example.com"}' },
			{ type: 'tool_call', callId: 'c', name: 'mail', arguments: '{"to":"bob@example.com"}', masked: '{"to":"[EMAIL_2]"}' },
			{ type: 'speech_started' },
		]);
	});
});
