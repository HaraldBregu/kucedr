import {
	Bot,
	Boxes,
	ChartNoAxesColumnIncreasing,
	CircleHelp,
	Download,
	Gauge,
	HardDrive,
	Keyboard,
	Layers,
	Lock,
	LogOut,
	Plug,
	Radio,
	Search,
	Settings,
	UserRound,
} from '@kucedr/icons';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ThemeSwitcher } from '@/components/kibo-ui/theme-switcher';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
	SidebarFooter,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
} from '@/components/ui/sidebar';
import { useApp } from '@/contexts';
import { useAuth } from '@/contexts/AuthContext';
import { useCommandMenu } from '@/contexts/command-menu';
import { useLock } from '@/hooks/lock';
import { playSound } from '@/lib/sounds/play';
import { getShortcutLabel } from '@shared/app_types';
import type { AccountUsage } from '@shared/auth_types';
import { platform } from '@/lib/platform';
import { isChatPath } from '@/chat/path';
import { ChannelsModal } from '@/pages/channels/Modal';
import { useSpaces } from '@/spaces/context';

export function AppSidebarFooter(): React.JSX.Element {
	const { t } = useTranslation();
	const { state: authState, localOnly } = useAuth();
	const { open: openCommandMenu } = useCommandMenu();
	const navigate = useNavigate();
	const { pathname } = useLocation();
	const { theme, setTheme } = useApp();
	const { state: lockState } = useLock();
	const [updateVersion, setUpdateVersion] = useState<string | null>(null);
	const [updating, setUpdating] = useState(false);
	const [updateFailed, setUpdateFailed] = useState(false);
	const [usage, setUsage] = useState<AccountUsage | null>(null);
	const { current } = useSpaces();
	// ponytail: refreshed on session changes, which creating or deleting a bot sets off
	const [hasBots, setHasBots] = useState(true);
	const [channels, setChannels] = useState(false);
	useEffect(() => {
		const check = (): void => void window.bots.list().then((list) => setHasBots(list.length > 0)).catch(() => undefined);
		check();
		return window.agent.onSessionsChanged(check);
	}, [current]);
	useEffect(() => {
		void window.app.getAvailableUpdate().then(setUpdateVersion);
		return window.app.onUpdateAvailable(setUpdateVersion);
	}, []);
	const authenticatedUser = authState.status === 'signedIn' ? authState.user : undefined;
	const showUsage = Boolean(authenticatedUser) && !localOnly;
	const accountItem = {
		title: t('settings.tabs.account'),
		description: authenticatedUser?.email ?? t('settings.sidebar.summary'),
		avatarPath: authenticatedUser?.avatarPath,
		icon: UserRound,
	};
	const menuItems = [
		{ path: '/settings/account', label: t('settings.tabs.account'), icon: UserRound },
		{ path: '/settings/usage', label: t('settings.usage.title'), icon: ChartNoAxesColumnIncreasing },
		{ path: '/settings/cloud', label: t('settings.tabs.storage'), icon: HardDrive },
		{ path: '/settings/models', label: t('settings.tabs.models'), icon: Boxes },
		{ path: '/settings/apps', label: t('settings.tabs.apps'), icon: Layers },
		{ path: '/settings/plugins', label: t('settings.tabs.plugins'), icon: Plug },
	];

	return (
		<SidebarFooter className="group/footer shrink-0 px-2 pt-1 pb-3">
			<div id="sidebar-footer-slot" className="empty:hidden pb-1" />
			<SidebarMenu>
				{updateVersion ? (
					<SidebarMenuItem>
						<Button
							type="button"
							size="sm"
							className="w-full group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:px-0"
							title={updateFailed ? t('settings.sidebar.updateFailed') : t('settings.sidebar.update', { version: updateVersion })}
							disabled={updating}
							onClick={() => {
								setUpdating(true);
								setUpdateFailed(false);
								void window.app.installUpdate().catch(() => setUpdateFailed(true)).finally(() => setUpdating(false));
							}}
						>
							<Download className="size-4.5" />
							<span className="group-data-[collapsible=icon]:hidden">
								{updating
									? t('settings.sidebar.updating')
									: t('settings.sidebar.update', { version: updateVersion })}
							</span>
						</Button>
						{updateFailed ? (
							<p role="alert" className="px-2 pt-1 text-xs text-destructive group-data-[collapsible=icon]:hidden">
								{t('settings.sidebar.updateFailed')}
							</p>
						) : null}
					</SidebarMenuItem>
				) : null}
				<SidebarMenuItem className="group-data-[collapsible=icon]:flex group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:gap-1">
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<SidebarMenuButton
								size="lg"
								tooltip={accountItem.title}
								aria-label={t('settings.sidebar.accountMenu', { name: accountItem.title })}
								className="h-10 pr-20 data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground group-data-[collapsible=icon]:justify-center"
							>
								<accountItem.icon className="size-4.5 shrink-0" />
								<span className="min-w-0 flex-1 truncate text-left text-sm font-medium group-data-[collapsible=icon]:hidden">
									{accountItem.title}
								</span>
							</SidebarMenuButton>
						</DropdownMenuTrigger>
						<Tooltip>
						<TooltipTrigger render={
						<Button
							type="button"
							variant="ghost"
							size="icon"
							className={`absolute ${showUsage ? 'right-11' : 'right-2'} top-1 z-10 shrink-0 rounded-md group-data-[collapsible=icon]:static group-data-[collapsible=icon]:size-8 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground dark:hover:bg-sidebar-accent`}
							aria-label={t('settings.title')}
							onClick={() => {
								playSound('navigate');
								navigate('/settings/general');
							}}
						>
							<Settings className="size-4.5" />
						</Button>
						} />
						<TooltipContent>{t('settings.title')}</TooltipContent>
						</Tooltip>
						<Tooltip>
						<TooltipTrigger render={
						<Button
							type="button"
							variant="ghost"
							size="icon"
							className={`absolute ${showUsage ? 'right-20' : 'right-11'} top-1 z-10 shrink-0 rounded-md group-data-[collapsible=icon]:static group-data-[collapsible=icon]:size-8 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground dark:hover:bg-sidebar-accent`}
							aria-label={t('settings.channels.title')}
							onClick={() => {
								playSound('navigate');
								setChannels(true);
							}}
						>
							<Radio className="size-4.5" />
						</Button>
						} />
						<TooltipContent>{t('settings.channels.title')}</TooltipContent>
						</Tooltip>
						{showUsage ? (
							<Tooltip
								onOpenChange={(open) => {
									if (open) void window.auth.usage().then(setUsage).catch(() => setUsage(null));
								}}
							>
								<TooltipTrigger render={
								<Button
									type="button"
									variant="ghost"
									size="icon"
									className="absolute right-2 top-1 z-10 shrink-0 rounded-md group-data-[collapsible=icon]:static group-data-[collapsible=icon]:size-8 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground dark:hover:bg-sidebar-accent"
									aria-label={t('settings.sidebar.usage')}
									onClick={() => {
										playSound('navigate');
										navigate('/settings/account');
									}}
								>
									<Gauge className="size-4.5" />
								</Button>
								} />
								<TooltipContent className="block w-56 space-y-1.5">
									<div className="flex justify-between gap-2 font-medium">
										{t('settings.sidebar.usage')}
										{usage ? (
											<span>
												{t('settings.sidebar.usageLeftPercent', {
													percent: usage.monthlyTokens ? Math.round((usage.remaining / usage.monthlyTokens) * 100) : 0,
												})}
											</span>
										) : null}
									</div>
									{usage ? (
										<>
											<div className="h-1.5 overflow-hidden rounded-full bg-background/20">
												<div
													className="h-full bg-background"
													style={{ width: `${usage.monthlyTokens ? (usage.remaining / usage.monthlyTokens) * 100 : 0}%` }}
												/>
											</div>
											<div>
												{t('settings.sidebar.usageLeft', {
													remaining: usage.remaining.toLocaleString(),
													total: usage.monthlyTokens.toLocaleString(),
												})}
											</div>
											{usage.purchased > 0 ? (
												<div>{t('settings.sidebar.usageCredits', { credits: usage.purchased.toLocaleString() })}</div>
											) : null}
											<div className="opacity-70">
												{t('settings.sidebar.usageResets', {
													date: new Date(usage.periodEnd).toLocaleDateString(),
												})}
											</div>
										</>
									) : null}
								</TooltipContent>
							</Tooltip>
						) : null}
						{hasBots ? null : (
						<Tooltip>
						<TooltipTrigger render={
						<Button
							type="button"
							variant="ghost"
							size="icon"
							className={`absolute ${showUsage ? 'right-29' : 'right-20'} top-1 z-10 shrink-0 rounded-md group-has-[#sidebar-footer-slot:not(:empty)]/footer:hidden  group-data-[collapsible=icon]:static group-data-[collapsible=icon]:size-8 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground dark:hover:bg-sidebar-accent`}
							aria-label={t('bots.new', 'New bot')}
							onClick={() => {
								playSound('navigate');
								navigate(isChatPath(pathname) ? pathname : '/home', { state: { newBot: true } });
							}}
						>
							<Bot className="size-4.5" />
						</Button>
						} />
						<TooltipContent>{t('bots.new', 'New bot')}</TooltipContent>
						</Tooltip>
						)}
						<DropdownMenuContent
							className="w-(--radix-dropdown-menu-trigger-width) min-w-56"
							side="right"
							align="end"
							sideOffset={4}
						>
							<DropdownMenuLabel className="p-0 font-normal">
								<div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
									<Avatar className="size-8 rounded-md">
										<AvatarImage src={accountItem.avatarPath} alt={accountItem.title} />
										<AvatarFallback className="rounded-md bg-primary text-primary-foreground dark:bg-accent dark:text-accent-foreground">
											<UserRound className="size-4" />
										</AvatarFallback>
									</Avatar>
									<div className="grid min-w-0 flex-1 text-left text-xs leading-tight">
										<span className="truncate font-medium">{accountItem.title}</span>
										{accountItem.description ? (
											<span className="truncate text-xs text-muted-foreground">
												{accountItem.description}
											</span>
										) : null}
									</div>
								</div>
							</DropdownMenuLabel>
							<DropdownMenuSeparator />
							<DropdownMenuGroup>
								{menuItems.map((item) => {
									const Icon = item.icon;
									return (
										<DropdownMenuItem key={item.path} asChild>
											<Link to={item.path}>
												<Icon />
												{item.label}
											</Link>
										</DropdownMenuItem>
									);
								})}
								<DropdownMenuItem onSelect={() => openCommandMenu()}>
									<Search />
									<span>{t('navigationBar.find')}</span>
									<span className="ml-auto text-xs tracking-widest text-muted-foreground">
										{getShortcutLabel('commandMenu', platform)}
									</span>
								</DropdownMenuItem>
								{lockState?.enabled ? (
									<DropdownMenuItem onSelect={() => void window.app.lockNow()}>
										<Lock />
										<span>{t('settings.privacy.lock.lockNow')}</span>
										<span className="ml-auto text-xs tracking-widest text-muted-foreground">
											{getShortcutLabel('lockNow', platform)}
										</span>
									</DropdownMenuItem>
								) : null}
								<div className="flex items-center justify-between px-2 py-1 text-sm">
									{t('settings.theme.title')}
									<ThemeSwitcher value={theme} onChange={setTheme} />
								</div>
							</DropdownMenuGroup>
							<DropdownMenuSeparator />
							<DropdownMenuGroup>
								<DropdownMenuItem asChild>
									<Link to="/settings/shortcuts">
										<Keyboard />
										{t('settings.shortcuts.title')}
									</Link>
								</DropdownMenuItem>
								<DropdownMenuItem onSelect={() => void window.app.openExternalUrl(__APP_LINKS__.help)}>
									<CircleHelp />
									{t('settings.sidebar.getHelp')}
								</DropdownMenuItem>
							</DropdownMenuGroup>
							{authenticatedUser ? (
								<>
									<DropdownMenuSeparator />
									<DropdownMenuItem
										onSelect={() => {
											void window.win.confirmSignOut().then((confirmed) => {
												if (confirmed) void window.auth.signOut();
											});
										}}
									>
										<LogOut />
										{t('settings.sidebar.signOut')}
									</DropdownMenuItem>
								</>
							) : null}
						</DropdownMenuContent>
					</DropdownMenu>
				</SidebarMenuItem>
			</SidebarMenu>
			<ChannelsModal open={channels} onOpenChange={setChannels} />
		</SidebarFooter>
	);
}
