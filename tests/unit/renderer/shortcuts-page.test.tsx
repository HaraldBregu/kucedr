import { render, screen, within } from '@testing-library/react';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../../../resources/i18n/en/main.json';
import ShortcutsPage from '../../../src/renderer/src/pages/settings/pages/shortcuts/Page';
import { SHORTCUTS } from '../../../src/shared/app_types';

let mockPlatform: 'mac' | 'win' | 'linux';

jest.mock('../../../src/renderer/src/lib/platform', () => ({
	get platform() {
		return mockPlatform;
	},
}));

const names = en.settings.shortcuts.keys;
const keys = (name: string): string | null => within(screen.getByText(name).parentElement!).getByText((_, element) => element?.tagName === 'KBD').textContent;

beforeAll(async () => {
	await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});

it.each(['win', 'linux'] as const)('leaves out the shortcuts that only a Mac has: %s', (platform) => {
	mockPlatform = platform;
	const { container } = render(<ShortcutsPage />);
	for (const name of [names.settings, names.back, names.forward]) expect(screen.queryByText(name)).not.toBeInTheDocument();
	expect(keys(names.commandMenu)).toBe('Ctrl+F');
	expect([...container.querySelectorAll('kbd')].map((key) => key.textContent)).not.toContain('');
});

it('lists them on a Mac', () => {
	mockPlatform = 'mac';
	const { container } = render(<ShortcutsPage />);
	expect([names.settings, names.back, names.forward].map(keys)).toEqual(['⌘,', '⌘[', '⌘]']);
	expect(container.querySelectorAll('kbd')).toHaveLength(SHORTCUTS.length);
});
