import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactElement, type ReactNode } from 'react';
import { AppWindow, Bot as BotIcon, Check, Globe, Layers, ListTodo, MonitorUp, Palette, Sparkles, SquareTerminal, type IconComponent } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Bot } from '@shared/bot';
import type { CodingCommand } from '@shared/coding_types';
import type { App } from '@shared/installed_app_types';
import type { PluginTheme } from '@shared/plugin_types';
import type { SkillInfo } from '@shared/skills_types';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { usePromptInput } from '@/components/ui/prompt-input';
import { useOpenApp } from '@/hooks/app';
import { TASK_COMMANDS } from '@/pages/home/hooks/commands';
import { SETTINGS_NAVIGATION } from '@/pages/settings/navigation';
import { loadable } from '@/lib/loadable';
import { BOT_HREF } from '@/lib/mention';
import { skillSourceLabel } from '@/lib/skill-source';
import { cn } from '@/lib/utils';
import { APP_EVENTS } from '@/lib/events';
import { IS_MAC } from '@/lib/platform';

const SETTINGS_PATHS = [
	'/settings/general',
	'/settings/cloud',
	'/settings/models',
	'/settings/plugins',
];

type SlashItem = {
	readonly group: string;
	/** Shown above the label: the plugin or harness a skill comes from. */
	readonly eyebrow?: string;
	readonly label: string;
	readonly hint?: string;
	readonly description?: string;
	readonly icon: IconComponent;
	readonly disabled?: boolean;
	readonly checked?: boolean;
	readonly run?: () => void;
	readonly insert?: string;
};

function PromptSlash({
	skillIds,
	allowed,
	harness,
	children,
}: {
	readonly skillIds: readonly string[];
	readonly allowed?: readonly string[];
	// The coding agent that answers in this chat: its own commands are listed in place of Kucedr's skills and task commands.
	readonly harness?: { readonly id: string; readonly name: string };
	readonly children: ReactNode;
}): ReactElement {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const botsWindow = useLocation().pathname === '/';
	const openApp = useOpenApp();
	const { value, setValue, triggerFileUpload, filesAccept, textareaRef } = usePromptInput();
	const listId = useId();
	const [selected, setSelected] = useState(0);
	const [dismissed, setDismissed] = useState(false);
	const [apps, setApps] = useState<App[]>([]);
	const [skills, setSkills] = useState<SkillInfo[]>([]);
	const [bots, setBots] = useState<Bot[]>([]);
	const [commands, setCommands] = useState<CodingCommand[]>([]);
	const [themes, setThemes] = useState<PluginTheme[]>([]);
	const [sidebarTranslucency, setSidebarTranslucency] = useState<boolean | null>(null);
	const [selectedTheme, setSelectedTheme] = useState<{ pluginId: string; themeId: string } | null>(null);
	const themeBeforePreview = useRef<{ theme: typeof selectedTheme }>(undefined);
	const text = value.trimStart();
	const query = /^\/\S*$/.test(text) ? text.slice(1).replaceAll('\\', '').toLowerCase() : null;

	useEffect(() => {
		setSelected(0);
		if (query === null) setDismissed(false);
	}, [query]);

	const active = query !== null;
	useEffect(() => {
		if (!active) return;
		void window.apps
			.list()
			.then(setApps)
			.catch(() => setApps([]));
		void window.skills
			.list()
			.then((items) => setSkills(loadable(items)))
			.catch(() => setSkills([]));
		void window.bots
			.list()
			.then(setBots)
			.catch(() => setBots([]));
	}, [active]);
	const harnessId = harness?.id;
	useEffect(() => {
		setCommands([]);
		if (!active || !harnessId) return;
		let current = true;
		void window.coding
			.listCommands(harnessId)
			.then((list) => current && setCommands(list))
			.catch(() => undefined);
		return () => {
			current = false;
		};
	}, [active, harnessId]);

	useEffect(() => {
		let active = true;
		const load = (): void => {
			void Promise.all([window.app.themes(), window.app.getSelectedTheme()]).then(([items, selection]) => {
				if (!active) return;
				setThemes(items.filter((item) => item.enabled));
				setSelectedTheme(selection);
			});
		};
		load();
		const off = window.app.onThemesChanged(load);
		void window.app.getSidebarTranslucency().then((enabled) => {
			if (active) setSidebarTranslucency(enabled);
		});
		const offTranslucency = window.app.onThemeModeChanged((data) => {
			setSidebarTranslucency(data.colors['sidebar-translucency-opacity'] !== '1');
		});
		return () => {
			active = false;
			off();
			offTranslucency();
		};
	}, []);

	const activeTheme = themes.find(
		(item) => item.plugin.id === selectedTheme?.pluginId && item.id === selectedTheme.themeId
	);
	const chooseTheme = (next: { pluginId: string; themeId: string } | null): void => {
		void window.app.setSelectedTheme(next).then(() => setSelectedTheme(next));
	};

	const themeGroup = t('settings.theme.title', 'Theme');
	const items: SlashItem[] =
		query === null
			? []
			: [
					...bots.map((bot) => ({
						group: t('bots.title', 'Bots'),
						label: bot.name,
						description: bot.detail,
						icon: BotIcon,
						insert: `[@${bot.name.replace(/[[\]\\]/g, '\\$&')}](${BOT_HREF}${bot.id}) `,
					})),
					...(harness
						? [
								// Every coding agent starts over the same way; its own command of that name would not outlast the turn.
								{ name: 'clear', description: t('slash.harnessClear', 'Start over with an empty context') },
								...commands.filter((command) => command.name !== 'clear' && command.name !== 'new'),
							].map((command: CodingCommand) => ({
								group: harness.name,
								label: `/${command.name}`,
								description: command.description,
								icon: SquareTerminal,
								insert: `/${command.name} `,
							}))
						: []),
					...(harness ? [] : skills.filter((skill) => !allowed || allowed.includes(skill.name))).map((skill) => {
						const on = skillIds.some((id) => id.toLowerCase() === skill.id.toLowerCase());
						return {
							group: t('slash.skills'),
							eyebrow: skillSourceLabel(skill, t('settings.filter.categories.local')),
							label: skill.name,
							description: skill.description,
							icon: Sparkles,
							checked: on,
							insert: on ? `/skill off ${skill.id} ` : `/skill ${skill.id} `,
						};
					}),
					...(harness ? [] : Object.keys(TASK_COMMANDS)).map((command) => ({
						group: t('slash.tasks'),
						label: command,
						description: t(`taskCommands.about.${command.slice(1)}`),
						icon: ListTodo,
						insert: `${command} `,
					})),
					...apps.filter((app) => !botsWindow || app.mode === 'window').map((app) => ({
						group: t('settings.tabs.apps', 'Apps'),
						label: app.title,
						icon: AppWindow,
						run: () => void openApp(app),
					})),
					{
						group: t('settings.tabs.apps', 'Apps'),
						label: t('settings.browser.title', 'Browser'),
						icon: Globe,
						run: () => window.dispatchEvent(new Event(APP_EVENTS.showBrowser)),
					},
					...(botsWindow ? [] : [{
						group: t('settings.tabs.apps', 'Apps'),
						label: t('terminal.title', 'Terminal'),
						icon: SquareTerminal,
						// The emptied message takes the focus in the next frame, before the terminal it opens.
						run: () => requestAnimationFrame(() => window.dispatchEvent(new Event(APP_EVENTS.showTerminal))),
					}]),
					...SETTINGS_NAVIGATION.filter((item) => SETTINGS_PATHS.includes(item.path)).map(
						(item) => ({
							group: t('settings.title', 'Settings'),
							label: t(item.labelKey),
							icon: item.icon,
							run: () => navigate(item.path),
						})
					),
					...(IS_MAC ? [{
						group: t('settings.title', 'Settings'),
						label: t('settings.application.sidebarTranslucency'),
						icon: Layers,
						checked: sidebarTranslucency ?? false,
						disabled: sidebarTranslucency === null,
						run: () => {
							const next = !sidebarTranslucency;
							setSidebarTranslucency(next);
							void window.app.setSidebarTranslucency(next).catch(() => setSidebarTranslucency(!next));
						},
					}] : []),
					{
						group: themeGroup,
						label: t('settings.theme.default'),
						hint: activeTheme ? undefined : t('settings.searchEngine.active', 'Active'),
						icon: Palette,
						run: () => chooseTheme(null),
					},
					...themes.map((item) => ({
						group: themeGroup,
						label: `${item.title} · ${item.plugin.name}`,
						hint: item === activeTheme ? t('settings.searchEngine.active', 'Active') : undefined,
						icon: Palette,
						run: () => chooseTheme({ pluginId: item.plugin.id, themeId: item.id }),
					})),
					{
						group: t('command.categories.files', 'Files'),
						label: t('slash.uploadFiles', 'Upload files'),
						hint: filesAccept === '' ? t('slash.noFiles', "This model doesn't accept files.") : undefined,
						icon: MonitorUp,
						disabled: filesAccept === '',
						run: triggerFileUpload,
					},
				].filter((item: SlashItem) => `${item.group} ${item.eyebrow ?? ''} ${item.label}`.toLowerCase().includes(query));
	const open = items.length > 0 && !dismissed;
	const previewing = open && items[selected]?.group === themeGroup;
	useEffect(() => {
		const before = themeBeforePreview.current;
		if (previewing || !before) return;
		themeBeforePreview.current = undefined;
		chooseTheme(before.theme);
	}, [previewing]);
	useEffect(() => {
		const input = textareaRef.current;
		if (!open || !input) return;
		input.setAttribute('aria-controls', listId);
		input.setAttribute('aria-activedescendant', `${listId}-${selected}`);
		return () => {
			input.removeAttribute('aria-controls');
			input.removeAttribute('aria-activedescendant');
		};
	}, [open, selected, listId, textareaRef]);

	const execute = (item: SlashItem): void => {
		if (item.disabled) return;
		if (item.group === themeGroup) themeBeforePreview.current = undefined;
		item.run?.();
		setValue(item.insert ?? '');
	};

	const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
		if (!open) return;
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			const next = (selected + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length;
			setSelected(next);
			if (items[next].group === themeGroup) {
				themeBeforePreview.current ??= { theme: selectedTheme };
				items[next].run?.();
			}
		} else if (event.key === 'Enter' || event.key === 'Tab') execute(items[selected]);
		else if (event.key === 'Escape') setDismissed(true);
		else return;
		event.preventDefault();
		event.stopPropagation();
	};

	return (
		<Popover open={open} onOpenChange={(next) => !next && setDismissed(true)}>
			<PopoverAnchor asChild>
				<div onKeyDownCapture={handleKeyDown}>{children}</div>
			</PopoverAnchor>
			<PopoverContent
				side="top"
				align="start"
				sideOffset={12}
				className="w-80 p-1"
				onOpenAutoFocus={(event) => event.preventDefault()}
				onCloseAutoFocus={(event) => event.preventDefault()}
			>
				<div id={listId} role="listbox" aria-label={t('terminal.commands', 'Commands')} className="max-h-72 overflow-y-auto">
					{items.map((item, index) => (
						<div key={`${item.group}-${item.eyebrow ?? ''}-${item.label}`}>
							{item.group !== items[index - 1]?.group ? (
								<div className="px-2 py-1.5 text-xs font-medium text-muted-foreground">
									{item.group}
								</div>
							) : null}
							<button
								type="button"
								id={`${listId}-${index}`}
								role="option"
								aria-selected={index === selected}
								aria-disabled={item.disabled}
								ref={index === selected ? (element) => element?.scrollIntoView({ block: 'nearest' }) : undefined}
								className={cn(
									'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm outline-none [&_svg]:size-4 [&_svg]:shrink-0',
									index === selected && 'bg-accent text-accent-foreground',
									item.disabled && 'opacity-50'
								)}
								onMouseDown={(event) => event.preventDefault()}
								onMouseEnter={() => setSelected(index)}
								onClick={() => execute(item)}
							>
								<item.icon />
								<span className="flex min-w-0 flex-col">
									{item.eyebrow ? (
										<span className="truncate text-xs text-muted-foreground">{item.eyebrow}</span>
									) : null}
									<span className="truncate">{item.label}</span>
									{item.description ? (
										<span className="truncate text-xs text-muted-foreground">{item.description}</span>
									) : null}
								</span>
								{item.checked && (
									<Check aria-hidden="true" className="ml-auto" />
								)}
								{item.hint ? (
									<span className="ml-auto truncate text-xs text-muted-foreground">
										{item.hint}
									</span>
								) : null}
							</button>
						</div>
					))}
				</div>
			</PopoverContent>
		</Popover>
	);
}

export { PromptSlash };
