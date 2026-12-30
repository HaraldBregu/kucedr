import { strip } from '../../../../src/main/shield/strip';

it('drops campaign tags and click ids and keeps the rest byte for byte', () => {
	expect(strip('https://shop.example/a?utm_source=mail&id=7&fbclid=x&q=a%20b+c#part?utm_x=1')).toBe(
		'https://shop.example/a?id=7&q=a%20b+c#part?utm_x=1'
	);
	expect(strip('https://shop.example/a?UTM_Medium=x&msclkid=1&gclid=2')).toBe('https://shop.example/a');
	expect(strip('https://shop.example/a?gclid#top')).toBe('https://shop.example/a#top');
});

it.each([
	'https://shop.example/a',
	'https://shop.example/a?id=7',
	'https://shop.example/a?utm=1&clid=2',
	'https://shop.example/a?next=/b%3Futm_source%3Dmail',
	'https://shop.example/a#?utm_source=mail',
])('leaves %s alone', (address) => {
	expect(strip(address)).toBeUndefined();
});
