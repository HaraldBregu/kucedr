import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

const SIDEBAR_WIDTH_ICON = '3rem';
const SIDEBAR_KEYBOARD_SHORTCUT = 'b';

type SidebarContextProps = {
	state: 'expanded' | 'collapsed';
	open: boolean;
	setOpen: (open: boolean) => void;
	openMobile: boolean;
	setOpenMobile: (open: boolean) => void;
	isMobile: boolean;
	toggleSidebar: () => void;
};

const SidebarContext = React.createContext<SidebarContextProps | null>(null);

function useSidebar(): SidebarContextProps {
	const context = React.useContext(SidebarContext);
	if (!context) {
		throw new Error('useSidebar must be used within a SidebarProvider.');
	}
	return context;
}

const SidebarRail = React.forwardRef<HTMLButtonElement, React.ComponentPropsWithoutRef<'button'>>(
	({ className, ...props }, ref) => {
		const { t } = useTranslation();
		const { toggleSidebar } = useSidebar();
		return (
			<button
				ref={ref}
				data-sidebar="rail"
				data-slot="sidebar-rail"
				aria-label={t('navigationBar.toggleSidebarTitle', 'Toggle Sidebar')}
				tabIndex={-1}
				onClick={toggleSidebar}
				title={t('navigationBar.toggleSidebarTitle', 'Toggle Sidebar')}
				className={cn(
					'absolute inset-y-0 z-20 hidden w-4 -translate-x-1/2 transition-all ease-linear group-data-[side=left]:-right-4 group-data-[side=right]:left-0 after:absolute after:inset-y-0 after:left-1/2 after:w-[2px] hover:after:bg-sidebar-border sm:flex',
					'in-data-[side=left]:cursor-w-resize in-data-[side=right]:cursor-e-resize',
					'[[data-side=left][data-state=collapsed]_&]:cursor-e-resize [[data-side=right][data-state=collapsed]_&]:cursor-w-resize',
					className
				)}
				{...props}
			/>
		);
	}
);
SidebarRail.displayName = 'SidebarRail';

const SidebarFooter = React.forwardRef<
	HTMLDivElement,
	React.ComponentPropsWithoutRef<'div'>
>(({ className, ...props }, ref) => (
	<div
		ref={ref}
		data-slot="sidebar-footer"
		className={cn('flex flex-col gap-2 p-2', className)}
		{...props}
	/>
));
SidebarFooter.displayName = 'SidebarFooter';

const SidebarMenu = React.forwardRef<HTMLUListElement, React.ComponentPropsWithoutRef<'ul'>>(
	({ className, ...props }, ref) => (
		<ul ref={ref} data-sidebar="menu" className={cn('flex w-full min-w-0 flex-col gap-1', className)} {...props} />
	)
);
SidebarMenu.displayName = 'SidebarMenu';

const SidebarMenuItem = React.forwardRef<HTMLLIElement, React.ComponentPropsWithoutRef<'li'>>(
	({ className, ...props }, ref) => <li ref={ref} data-sidebar="menu-item" className={cn('group/menu-item relative', className)} {...props} />
);
SidebarMenuItem.displayName = 'SidebarMenuItem';

interface SidebarMenuButtonProps extends React.ComponentPropsWithoutRef<'button'> {
	readonly size?: 'default' | 'sm' | 'lg';
	readonly isActive?: boolean;
	readonly tooltip?: string | React.ComponentProps<typeof TooltipContent>;
}

const SidebarMenuButton = React.forwardRef<HTMLButtonElement, SidebarMenuButtonProps>(
	({ className, size = 'default', isActive = false, tooltip, ...props }, ref) => {
		const sidebar = React.useContext(SidebarContext);
		const button = (
			<button
				ref={ref}
				data-sidebar="menu-button"
				data-size={size}
				data-active={isActive}
				className={cn(
					'peer/menu-button flex w-full items-center gap-2 overflow-hidden rounded-md px-2.5 py-2 text-left text-sm outline-none transition-[width,height,padding,color,background-color] group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:p-2! hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring disabled:pointer-events-none disabled:opacity-50 data-[active=true]:bg-sidebar-accent data-[active=true]:font-medium data-[active=true]:text-sidebar-accent-foreground',
					size === 'sm' && 'h-7 text-xs',
					size === 'default' && 'h-9',
					size === 'lg' && 'h-12 group-data-[collapsible=icon]:p-0!',
					className
				)}
				{...props}
			/>
		);
		if (!tooltip) return button;
		return (
			<Tooltip>
				<TooltipTrigger render={button} />
				<TooltipContent
					side="right"
					align="center"
					hidden={sidebar?.state !== 'collapsed' || sidebar.isMobile}
					{...(typeof tooltip === 'string' ? { children: tooltip } : tooltip)}
				/>
			</Tooltip>
		);
	}
);
SidebarMenuButton.displayName = 'SidebarMenuButton';

const SidebarGroup = React.forwardRef<HTMLDivElement, React.ComponentPropsWithoutRef<'div'>>(
	({ className, ...props }, ref) => (
		<div ref={ref} data-sidebar="group" className={cn('relative flex w-full min-w-0 flex-col', className)} {...props} />
	)
);
SidebarGroup.displayName = 'SidebarGroup';

const SidebarGroupLabel = React.forwardRef<HTMLDivElement, React.ComponentPropsWithoutRef<'div'>>(
	({ className, ...props }, ref) => (
		<div
			ref={ref}
			data-sidebar="group-label"
			className={cn(
				'flex h-8 shrink-0 items-center rounded-md px-2.5 text-xs font-medium text-sidebar-foreground/70 outline-none transition-[margin,opacity] duration-200 ease-linear group-data-[collapsible=icon]:-mt-8 group-data-[collapsible=icon]:opacity-0 focus-visible:ring-2 focus-visible:ring-sidebar-ring [&>svg]:size-4.5 [&>svg]:shrink-0',
				className
			)}
			{...props}
		/>
	)
);
SidebarGroupLabel.displayName = 'SidebarGroupLabel';

const SidebarGroupContent = React.forwardRef<HTMLDivElement, React.ComponentPropsWithoutRef<'div'>>(
	({ className, ...props }, ref) => (
		<div ref={ref} data-sidebar="group-content" className={cn('w-full text-sm', className)} {...props} />
	)
);
SidebarGroupContent.displayName = 'SidebarGroupContent';

export {
	SIDEBAR_KEYBOARD_SHORTCUT,
	SIDEBAR_WIDTH_ICON,
	SidebarContext,
	SidebarFooter,
	SidebarGroup,
	SidebarGroupContent,
	SidebarGroupLabel,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarRail,
	useSidebar,
};
