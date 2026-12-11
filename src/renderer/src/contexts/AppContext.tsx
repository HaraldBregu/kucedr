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
import i18n from '../i18n';
import { configureSounds } from '@/lib/sounds/configure';
import { playSound } from '@/lib/sounds/play';
import { useAppTheme } from '@/components/app/navigationbar/hooks/useAppTheme';
import {
	VOICE_AGENT_APPEARANCES,
	type AppFont,
	type AppLanguage,
	type AppTheme,
	type ChatTextSize,
	type VoiceAgentAppearance,
} from '../../../shared/app_types';

const LANGUAGE_STORAGE_KEY = 'app-language';
const THEME_STORAGE_KEY = 'app-theme';
const VOICE_AGENT_APPEARANCE_STORAGE_KEY = 'voice-agent-appearance';
const CHAT_TEXT_SIZE_STORAGE_KEY = 'chat-text-size';
const FONT_STORAGE_KEY = 'app-font';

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

export type { AppFont, AppLanguage, AppTheme, ChatTextSize, VoiceAgentAppearance };
export type SidebarState = 'expanded' | 'collapsed';

export interface AppContextValue {
	language: AppLanguage;
	setLanguage: (language: AppLanguage) => void;
	theme: AppTheme;
	setTheme: (theme: AppTheme) => void;
	soundFeedbackEnabled: boolean;
	setSoundFeedbackEnabled: (enabled: boolean) => void;
	voiceAgentAppearance: VoiceAgentAppearance;
	setVoiceAgentAppearance: (appearance: VoiceAgentAppearance) => void;
	chatTextSize: ChatTextSize;
	setChatTextSize: (size: ChatTextSize) => void;
	chatOutline: boolean;
	setChatOutline: (enabled: boolean) => void;
	font: AppFont;
	setFont: (font: AppFont) => void;
	resetState: () => void;
}

interface AppProviderProps {
	children: ReactNode;
	initialState?: {
		language?: AppLanguage;
		theme?: AppTheme;
		voiceAgentAppearance?: VoiceAgentAppearance;
	};
}

function readPersistedLanguage(): AppLanguage {
	try {
		const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
		if (stored === 'en' || stored === 'it') return stored;
	} catch {
		/* empty */
	}
	return 'en';
}

function readPersistedTheme(): AppTheme {
	try {
		const stored = localStorage.getItem(THEME_STORAGE_KEY);
		if (stored === 'light' || stored === 'dark' || stored === 'system') return stored;
	} catch {
		/* empty */
	}
	return 'dark';
}

function readPersistedVoiceAgentAppearance(): VoiceAgentAppearance {
	try {
		const stored = localStorage.getItem(VOICE_AGENT_APPEARANCE_STORAGE_KEY);
		if (VOICE_AGENT_APPEARANCES.includes(stored as VoiceAgentAppearance)) {
			return stored as VoiceAgentAppearance;
		}
	} catch {
		/* empty */
	}
	return 'persona';
}

function readPersistedChatTextSize(): ChatTextSize {
	try {
		const stored = localStorage.getItem(CHAT_TEXT_SIZE_STORAGE_KEY);
		if (stored && Object.hasOwn(CHAT_TEXT_SIZES, stored)) return stored as ChatTextSize;
	} catch {
		/* empty */
	}
	return 'medium';
}

function readPersistedFont(): AppFont {
	try {
		const stored = localStorage.getItem(FONT_STORAGE_KEY);
		if (stored && Object.hasOwn(APP_FONTS, stored)) return stored as AppFont;
	} catch {
		/* empty */
	}
	return 'inter';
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
	const [soundFeedbackEnabled, setSoundFeedbackEnabledState] = useState(false);
	const soundPreferenceVersion = useRef(0);
	const [language, setLanguageState] = useState<AppLanguage>(
		initialState?.language ?? readPersistedLanguage()
	);
	const [theme, setThemeState] = useState<AppTheme>(
		initialState?.theme ?? readPersistedTheme()
	);
	const [voiceAgentAppearance, setVoiceAgentAppearanceState] = useState<VoiceAgentAppearance>(
		initialState?.voiceAgentAppearance ?? readPersistedVoiceAgentAppearance()
	);
	const [chatTextSize, setChatTextSizeState] = useState<ChatTextSize>(readPersistedChatTextSize);
	const [chatOutline, setChatOutlineState] = useState(false);
	const [font, setFontState] = useState<AppFont>(readPersistedFont);

	// localStorage is the synchronous paint cache (avoids a theme/language flash);
	// the app settings store is the durable source of truth, hydrated on mount.
	const hydrated = useRef(false);

	const setLanguage = useCallback((next: AppLanguage) => setLanguageState(next), []);
	const setTheme = useCallback((next: AppTheme) => {
		if (next === theme) return;
		playSound('theme');
		setThemeState(next);
	}, [theme]);
	const setSoundFeedbackEnabled = useCallback((enabled: boolean) => {
		soundPreferenceVersion.current += 1;
		configureSounds(enabled);
		setSoundFeedbackEnabledState(enabled);
		void window.app.setSoundFeedbackEnabled(enabled);
		if (enabled) playSound('navigate');
	}, []);
	const setVoiceAgentAppearance = useCallback(
		(next: VoiceAgentAppearance) => setVoiceAgentAppearanceState(next),
		[]
	);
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
	const resetState = useCallback(() => {
		setLanguageState(readPersistedLanguage());
		setThemeState(readPersistedTheme());
		setVoiceAgentAppearanceState(readPersistedVoiceAgentAppearance());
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
		const offAppearanceChanged = window.app.onVoiceAgentAppearanceChanged(
			setVoiceAgentAppearanceState
		);
		void Promise.all([
			window.app.getLanguage(),
			window.app.getTheme(),
			window.app.getVoiceAgentAppearance(),
		]).then(([lang, th, appearance]) => {
			setLanguageState(lang);
			setThemeState(th);
			setVoiceAgentAppearanceState(appearance);
			hydrated.current = true;
		});
		return offAppearanceChanged;
	}, []);

	useEffect(() => {
		i18n.changeLanguage(language);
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
		if (hydrated.current) void window.app.setTheme(theme);
		if (theme !== 'system') return;
		const mq = window.matchMedia('(prefers-color-scheme: dark)');
		const onChange = (): void => applyTheme('system');
		mq.addEventListener('change', onChange);
		return () => mq.removeEventListener('change', onChange);
	}, [theme]);

	useEffect(() => {
		try {
			localStorage.setItem(VOICE_AGENT_APPEARANCE_STORAGE_KEY, voiceAgentAppearance);
		} catch {
			/* empty */
		}
		if (hydrated.current) void window.app.setVoiceAgentAppearance(voiceAgentAppearance);
	}, [voiceAgentAppearance]);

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

	const value = useMemo<AppContextValue>(
		() => ({
			language,
			setLanguage,
			theme,
			setTheme,
			soundFeedbackEnabled,
			setSoundFeedbackEnabled,
			voiceAgentAppearance,
			setVoiceAgentAppearance,
			chatTextSize,
			setChatTextSize,
			chatOutline,
			setChatOutline,
			font,
			setFont,
			resetState,
		}),
		[
			language,
			setLanguage,
			theme,
			setTheme,
			soundFeedbackEnabled,
			setSoundFeedbackEnabled,
			voiceAgentAppearance,
			setVoiceAgentAppearance,
			chatTextSize,
			setChatTextSize,
			chatOutline,
			setChatOutline,
			font,
			setFont,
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
