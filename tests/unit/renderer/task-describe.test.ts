import i18n, { type TFunction } from 'i18next';
import en from '../../../resources/i18n/en/main.json';
import { describeSchedule } from '../../../src/renderer/src/pages/settings/pages/tasks/schedule';
import { describeSpend } from '../../../src/renderer/src/pages/settings/pages/tasks/spend';

let t: TFunction;

beforeAll(async () => {
	const instance = i18n.createInstance();
	t = await instance.init({ lng: 'en', resources: { en: { translation: en } } });
});

it.each([
	[undefined, 'Not scheduled'],
	['* * * * *', 'Every minute'],
	['*/15 * * * *', 'Every 15 minutes'],
	['0 * * * *', 'Every hour'],
	['0 */6 * * *', 'Every 6 hours'],
	['5 9 * * *', 'Every day at 09:05'],
	['0 30 7 * * *', 'Every day at 07:30'],
	['0 8 1 * *', 'Every month at 08:00'],
	['0 9 * * 1', '0 9 * * 1'],
	['0 9 15 * *', '0 9 15 * *'],
	['0 9 * 3 *', '0 9 * 3 *'],
	['30 0 9 * * *', '30 0 9 * * *'],
])('says when a task runs: %s', (expression, text) => {
	expect(describeSchedule(expression, t)).toBe(text);
});

it('shows the cost of a task down to a hundredth of a cent', () => {
	expect(describeSpend({ tokens: 12_345, costMicros: 1_234_500, unknownCalls: 0 }, t, 'en-US')).toBe('$1.2345 · 12,345 tokens');
});

it('never passes a cost off as whole when a call reported none', () => {
	expect(describeSpend({ tokens: 10, costMicros: 20_000, unknownCalls: 1 }, t, 'en-US')).toBe('Cost unknown, at least $0.02 · 10 tokens');
});

it('names the Kucedr tokens a task took', () => {
	expect(describeSpend({ tokens: 10, costMicros: 0, unknownCalls: 0, credits: 1500 }, t, 'en-US')).toBe('$0.00 · 10 tokens · 1,500 Kucedr tokens');
});
