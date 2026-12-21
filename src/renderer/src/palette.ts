import { DARK_THEME_COLORS, LIGHT_THEME_COLORS } from '@shared/theme';
import type { AppThemeColors } from '@shared/app_types';

// Paints the app's palette before main sends the theme, from the same values main sends.
const declarations = (colors: AppThemeColors): string =>
	Object.entries(colors)
		.map(([name, value]) => `--${name}: ${value};`)
		.join('');
const dark = Object.fromEntries(
	Object.entries(DARK_THEME_COLORS).filter(([name, value]) => LIGHT_THEME_COLORS[name] !== value)
);
const style = document.createElement('style');
style.textContent = `:root{${declarations(LIGHT_THEME_COLORS)}}.dark{${declarations(dark)}}`;
document.head.prepend(style);
