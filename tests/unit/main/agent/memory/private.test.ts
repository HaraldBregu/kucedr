import { privateContent } from '../../../../../src/main/memory/private';

const value = 'a1B2c3D4'.repeat(5);

it.each([
	['a provider key', `My key is ${'sk-'}${value}`],
	['a GitHub token', `Token ${'ghp_'}${value}`],
	['a GitLab token', `GitLab ${'glpat-'}${value}`],
	['a Hugging Face token', `Hugging Face ${'hf_'}${value}`],
	['an npm token', `${'npm_'}${value}`],
	['an assigned key', `api_key=${value}`],
	['a key stated in a sentence', `My API key is ${value}`],
	['a token stated in a sentence', `The deploy token is ${value}.`],
	['a labelled secret', `secret: ${value}`],
	['a short password label', 'pwd: tulip-harbor-91'],
	['a password by name', 'My wifi password is tulip-harbor'],
	['an Italian sentence', `Il token è ${value}`],
	['a bearer header', `Use Bearer ${value} for the staging API`],
	['a signed web token', `Session ${'eyJ'}${value}.${value}.${value}`],
	['a long hex value', `Webhook value ${'9f86d081'.repeat(5)}`],
	['a private key block', '-----BEGIN RSA PRIVATE KEY-----'],
	['a password in a URL', 'Database is postgres://admin:hunter2@db.example.com/app'],
	['a PIN', 'My bank PIN is 4821'],
	['a card number', 'Card 4111 1111 1111 1111 expires 12/29'],
	['a bank account number', 'Send it to IT60 X054 2811 1010 0000 0123 456'],
])('rejects %s', (_name, text) => {
	expect(privateContent(text)).toBe(true);
});

it.each([
	'Prefers concise answers.',
	'Released Kucedr 1.2.3 at commit 9df630d757.',
	'The image is library/image-1794162203018-c2e13d11-c9d3-423b-bc04-d3adaf1f5692.png.',
	'The secret to good coffee is fresh beans.',
	'Wants a token budget of 4000 per prompt.',
	'The token limit is 128000.',
	'Order 4111 1111 1111 1112 arrived on Monday.',
	'Pins the sidebar on the left.',
])('keeps %s', (text) => {
	expect(privateContent(text)).toBe(false);
});
