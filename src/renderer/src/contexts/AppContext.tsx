import React, {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
	type ReactNode,
} from 'react';
import i18n, { getInitialLanguage, LANGUAGE_STORAGE_KEY } from '../i18n';
import { configureSounds } from '@/lib/sounds/configure';
import { playSound } from '@/lib/sounds/play';
import { useAppTheme } from '@/components/app/navigationbar/hooks/useAppTheme';
import {
	APP_SETTING_DEFAULTS,
	type AppFont,
	type AppLanguage,
	type AppTheme,
	type ChatTextSize,
} from '../../../shared/app_types';

const THEME_STORAGE_KEY = 'app-theme';
const CHAT_TEXT_SIZE_STORAGE_KEY = 'chat-text-size';
const FONT_STORAGE_KEY = 'app-font';
const ICON_STROKE_STORAGE_KEY = 'icon-stroke';

export const CHAT_TEXT_SIZES: Record<ChatTextSize, string> = {
	'extra-small': '13px',
	small: '14px',
	medium: '16px',
	large: '18px',
	'extra-large': '20px',
};

const APP_FONTS: Record<AppFont, string> = {
	inter: "'Inter Variable', var(--font-sans)",
	atkinson: "'Atkinson Hyperlegible', var(--font-sans)",
	system: 'var(--font-sans)',
};

export type { AppFont, AppLanguage, AppTheme, ChatTextSize };
export type SidebarState = 'expanded' | 'collapsed';

export interface AppContextValue {
	language: AppLanguage;
	setLanguage: (language: AppLanguage) => void;
	theme: AppTheme;
	setTheme: (theme: AppTheme) => void;
	soundFeedbackEnabled: boolean;
	setSoundFeedbackEnabled: (enabled: boolean) => void;
	chatTextSize: ChatTextSize;
	setChatTextSize: (size: ChatTextSize) => void;
	chatFullWidth: boolean;
	chatOutline: boolean;
	setChatOutline: (enabled: boolean) => void;
	font: AppFont;
	setFont: (font: AppFont) => void;
	iconStroke: number;
	setIconStroke: (stroke: number) => void;
	resetState: () => void;
}

interface AppProviderProps {
	children: ReactNode;
	initialState?: {
		language?: AppLanguage;
		theme?: AppTheme;
	};
}

function readPersistedTheme(): AppTheme {
	try {
		const stored = localStorage.getItem(THEME_STORAGE_KEY);
		if (stored === 'light' || stored === 'dark' || stored === 'system') return stored;
	} catch {
		/* empty */
	}
	return APP_SETTING_DEFAULTS.theme;
}

function readPersistedChatTextSize(): ChatTextSize {
	try {
		const stored = localStorage.getItem(CHAT_TEXT_SIZE_STORAGE_KEY);
		if (stored && Object.hasOwn(CHAT_TEXT_SIZES, stored)) return stored as ChatTextSize;
	} catch {
		/* empty */
	}
	return APP_SETTING_DEFAULTS.chatTextSize;
}

function readPersistedFont(): AppFont {
	try {
		const stored = localStorage.getItem(FONT_STORAGE_KEY);
		if (stored && Object.hasOwn(APP_FONTS, stored)) return stored as AppFont;
	} catch {
		/* empty */
	}
	return APP_SETTING_DEFAULTS.font;
}

function readPersistedIconStroke(): number {
	try {
		const stored = Number(localStorage.getItem(ICON_STROKE_STORAGE_KEY));
		if (stored) return stored;
	} catch {
		/* empty */
	}
	return APP_SETTING_DEFAULTS.iconStroke;
}

function applyTheme(theme: AppTheme): void {
	const dark =
		theme === 'dark' ||
		(theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
	document.documentElement.classList.toggle('dark', dark);
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children, initialState }: AppProviderProps): React.JSX.Element {
	useAppTheme();
	const [soundFeedbackEnabled, setSoundFeedbackEnabledState] = useState(APP_SETTING_DEFAULTS.soundFeedbackEnabled);
	const soundPreferenceVersion = useRef(0);
	const [language, setLanguageState] = useState<AppLanguage>(
		initialState?.language ?? getInitialLanguage()
	);
	const [theme, setThemeState] = useState<AppTheme>(
		initialState?.theme ?? readPersistedTheme()
	);
	const [chatTextSize, setChatTextSizeState] = useState<ChatTextSize>(readPersistedChatTextSize);
	const [chatFullWidth, setChatFullWidth] = useState(APP_SETTING_DEFAULTS.chatFullWidth);
	const [chatOutline, setChatOutlineState] = useState(APP_SETTING_DEFAULTS.chatOutline);
	const [font, setFontState] = useState<AppFont>(readPersistedFont);
	const [iconStroke, setIconStrokeState] = useState(readPersistedIconStroke);

	// localStorage is the synchronous paint cache (avoids a theme/language flash);
	// the app settings store is the durable source of truth, hydrated on mount.
	const hydrated = useRef(false);

	const setLanguage = useCallback((next: AppLanguage) => setLanguageState(next), []);
	const setTheme = useCallback((next: AppTheme) => {
		if (next === theme) return;
		playSound('theme');
		setThemeState(next);
		void window.app.setTheme(next);
	}, [theme]);
	const setSoundFeedbackEnabled = useCallback((enabled: boolean) => {
		soundPreferenceVersion.current += 1;
		configureSounds(enabled);
		setSoundFeedbackEnabledState(enabled);
		void window.app.setSoundFeedbackEnabled(enabled);
		if (enabled) playSound('navigate');
	}, []);
	const setChatTextSize = useCallback((size: ChatTextSize) => {
		setChatTextSizeState(size);
		void window.app.setChatTextSize(size);
	}, []);
	const setChatOutline = useCallback((enabled: boolean) => {
		setChatOutlineState(enabled);
		void window.app.setChatOutline(enabled);
	}, []);
	const setFont = useCallback((next: AppFont) => {
		setFontState(next);
		void window.app.setFont(next);
	}, []);
	const setIconStroke = useCallback((next: number) => {
		setIconStrokeState(next);
		void window.app.setIconStroke(next);
	}, []);
	const resetState = useCallback(() => {
		setLanguageState(getInitialLanguage());
		setThemeState(readPersistedTheme());
	}, []);

	useEffect(() => {
		let active = true;
		const version = soundPreferenceVersion.current;
		const apply = (enabled: boolean): void => {
			if (!active) return;
			configureSounds(enabled);
			setSoundFeedbackEnabledState(enabled);
		};
		const unsubscribe = window.app.onSoundFeedbackEnabledChanged((enabled) => {
			soundPreferenceVersion.current += 1;
			apply(enabled);
		});
		void window.app.getSoundFeedbackEnabled().then((enabled) => {
			if (version === soundPreferenceVersion.current) apply(enabled);
		});
		return () => {
			active = false;
			unsubscribe();
			configureSounds(false);
		};
	}, []);

	useEffect(() => {
		void Promise.all([window.app.getLanguage(), window.app.getTheme()]).then(([lang, th]) => {
			setLanguageState(lang);
			setThemeState(th);
			hydrated.current = true;
		});
	}, []);

	useEffect(() => {
		i18n.changeLanguage(language);
		document.documentElement.lang = language;
		try {
			localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
		} catch {
			/* empty */
		}
		if (hydrated.current) void window.app.setLanguage(language);
	}, [language]);

	useEffect(() => {
		applyTheme(theme);
		try {
			localStorage.setItem(THEME_STORAGE_KEY, theme);
		} catch {
			/* empty */
		}
		if (theme !== 'system') return;
		const mq = window.matchMedia('(prefers-color-scheme: dark)');
		const onChange = (): void => applyTheme('system');
		mq.addEventListener('change', onChange);
		return () => mq.removeEventListener('change', onChange);
	}, [theme]);

	useEffect(() => {
		document.documentElement.style.setProperty('--chat-text-size', CHAT_TEXT_SIZES[chatTextSize]);
		try {
			localStorage.setItem(CHAT_TEXT_SIZE_STORAGE_KEY, chatTextSize);
		} catch {
			/* empty */
		}
	}, [chatTextSize]);

	useEffect(() => {
		void window.app.getChatTextSize().then(setChatTextSizeState);
		return window.app.onChatTextSizeChanged(setChatTextSizeState);
	}, []);

	useEffect(() => {
		void window.app.getChatFullWidth().then(setChatFullWidth);
		return window.app.onChatFullWidthChanged(setChatFullWidth);
	}, []);

	useEffect(() => {
		void window.app.getChatOutline().then(setChatOutlineState);
	}, []);

	useEffect(() => {
		document.documentElement.style.setProperty('--app-font', APP_FONTS[font]);
		try {
			localStorage.setItem(FONT_STORAGE_KEY, font);
		} catch {
			/* empty */
		}
	}, [font]);

	useEffect(() => {
		void window.app.getFont().then(setFontState);
		return window.app.onFontChanged(setFontState);
	}, []);

	useEffect(() => {
		document.documentElement.style.setProperty('--icon-stroke', String(iconStroke));
		try {
			localStorage.setItem(ICON_STROKE_STORAGE_KEY, String(iconStroke));
		} catch {
			/* empty */
		}
	}, [iconStroke]);

	useEffect(() => {
		void window.app.getIconStroke().then(setIconStrokeState);
		return window.app.onIconStrokeChanged(setIconStrokeState);
	}, []);

	useEffect(() => window.app.onLanguageChanged(setLanguageState), []);

	useEffect(() => window.app.onThemeModeChanged((data) => setThemeState(data.themeMode)), []);

	const value = useMemo<AppContextValue>(
		() => ({
			language,
			setLanguage,
			theme,
			setTheme,
			soundFeedbackEnabled,
			setSoundFeedbackEnabled,
			chatTextSize,
			setChatTextSize,
			chatFullWidth,
			chatOutline,
			setChatOutline,
			font,
			setFont,
			iconStroke,
			setIconStroke,
			resetState,
		}),
		[
			language,
			setLanguage,
			theme,
			setTheme,
			soundFeedbackEnabled,
			setSoundFeedbackEnabled,
			chatTextSize,
			setChatTextSize,
			chatFullWidth,
			chatOutline,
			setChatOutline,
			font,
			setFont,
			iconStroke,
			setIconStroke,
			resetState,
		]
	);

	return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
	const ctx = useContext(AppContext);
	if (ctx === undefined) throw new Error('useApp must be used within an AppProvider');
	return ctx;
}
