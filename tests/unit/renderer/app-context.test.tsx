import { act, renderHook } from '@testing-library/react';
import { AppProvider, useApp } from '../../../src/renderer/src/contexts/AppContext';
import { flush } from './flush';

const heard = new Map<string, (value: never) => void>();
const stored: Record<string, unknown> = { getLanguage: 'en', getTheme: 'light', getSoundFeedbackEnabled: false, getChatOutline: true, getChatFullWidth: false, getChatTextSize: 'medium', getFont: 'system', getIconStroke: 2 };
const asked = jest.fn();
const tell = (name: string, value: unknown): void => act(() => heard.get(name)!(value as never));

beforeEach(() => {
	localStorage.clear();
	heard.clear();
	asked.mockReset();
	window.matchMedia = jest.fn(() => ({ matches: false, addEventListener: jest.fn(), removeEventListener: jest.fn() })) as never;
	const app = new Proxy({} as Record<string, unknown>, {
		get: (_target, name: string) =>
			name.startsWith('on')
				? (listener: (value: never) => void) => {
						heard.set(name, listener);
						return () => heard.delete(name);
					}
				: (...args: unknown[]) => {
						if (name.startsWith('set')) asked(name, ...args);
						return Promise.resolve(stored[name]);
					},
	});
	Object.defineProperty(window, 'app', { configurable: true, value: app });
});

const show = async () => {
	const { result } = renderHook(() => useApp(), { wrapper: AppProvider });
	await flush();
	return result;
};

it('follows the language picked in another window, and passes on only the one picked here', async () => {
	const shown = await show();
	expect(shown.current.language).toBe('en');
	tell('onLanguageChanged', 'it');
	await flush();
	expect(shown.current.language).toBe('it');
	expect(document.documentElement.lang).toBe('it');
	expect(asked).not.toHaveBeenCalled();
	act(() => shown.current.setLanguage('en'));
	expect(shown.current.language).toBe('en');
	expect(asked.mock.calls).toEqual([['setLanguage', 'en']]);
});

it('shows or hides the outline of chats as another window says', async () => {
	const shown = await show();
	expect(shown.current.chatOutline).toBe(true);
	tell('onChatOutlineChanged', false);
	expect(shown.current.chatOutline).toBe(false);
	expect(asked).not.toHaveBeenCalled();
});
