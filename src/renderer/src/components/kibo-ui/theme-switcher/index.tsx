'use client';

import { useControllableState } from '@radix-ui/react-use-controllable-state';
import { Monitor, Moon, Sun } from '@kucedr/icons';
import { motion } from 'motion/react';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

const themes = [
	{
		key: 'system',
		icon: Monitor,
		labelKey: 'settings.theme.systemTheme',
	},
	{
		key: 'light',
		icon: Sun,
		labelKey: 'settings.theme.lightTheme',
	},
	{
		key: 'dark',
		icon: Moon,
		labelKey: 'settings.theme.darkTheme',
	},
];

export type ThemeSwitcherProps = {
	value?: 'light' | 'dark' | 'system';
	onChange?: (theme: 'light' | 'dark' | 'system') => void;
	defaultValue?: 'light' | 'dark' | 'system';
	className?: string;
};

export const ThemeSwitcher = ({
	value,
	onChange,
	defaultValue = 'system',
	className,
}: ThemeSwitcherProps) => {
	const { t } = useTranslation();
	const [theme, setTheme] = useControllableState({
		defaultProp: defaultValue,
		prop: value,
		onChange,
	});

	const handleThemeClick = useCallback(
		(themeKey: 'light' | 'dark' | 'system') => {
			setTheme(themeKey);
		},
		[setTheme]
	);

	return (
		<div
			className={cn(
				'relative isolate flex h-8 rounded-full bg-background p-1 ring-1 ring-border',
				className
			)}
		>
			{themes.map(({ key, icon: Icon, labelKey }) => {
				const isActive = theme === key;

				return (
					<button
						aria-label={t(labelKey)}
						aria-pressed={isActive}
						className="relative h-6 w-6 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
						key={key}
						onClick={() => handleThemeClick(key as 'light' | 'dark' | 'system')}
						type="button"
					>
						{isActive && (
							<motion.div
								className="absolute inset-0 rounded-full bg-secondary"
								layoutId="activeTheme"
								transition={{ type: 'spring', duration: 0.5 }}
							/>
						)}
						<Icon
							className={cn(
								'relative z-10 m-auto h-4 w-4',
								isActive ? 'text-foreground' : 'text-muted-foreground'
							)}
						/>
					</button>
				);
			})}
		</div>
	);
};
