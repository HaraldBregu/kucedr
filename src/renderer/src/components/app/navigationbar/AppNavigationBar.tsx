import { useTranslation } from 'react-i18next';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Menu } from '@kucedr/icons';
import type { AppNavigationBarButton as AppNavigationBarButtonDescriptor } from '@shared/window_types';
import { Button } from '@/components/ui/button';
import { NavigationBarContainer } from './NavigationBarContainer';
import { NavigationBarLeftContainer } from './NavigationBarLeftContainer';
import { NavigationBarRightContainer } from './NavigationBarRightContainer';
import { AppNavigationBarButton } from './AppNavigationBarButton';
import { WindowControls } from './components/WindowControls';
import { useAppWindowState } from './hooks/useAppWindowState';
import { IS_MAC } from '@/lib/platform';

interface AppNavigationBarProps {
	readonly leftButtons?: AppNavigationBarButtonDescriptor[];
	readonly rightButtons?: AppNavigationBarButtonDescriptor[];
}

export function AppNavigationBar({
	leftButtons = [],
	rightButtons = [],
}: AppNavigationBarProps): React.JSX.Element {
	const { t } = useTranslation();
	const isMaximized = useAppWindowState();

	return (
		<NavigationBarContainer>
			<NavigationBarLeftContainer isMac={IS_MAC}>
				{!IS_MAC ? (
					<Tooltip>
						<TooltipTrigger render={
							<Button
								type="button"
								variant="ghost"
								size="icon"
								className="ml-2 rounded-full"
								onClick={() => window.win.popupMenu()}
								aria-label={t('navigationBar.applicationMenu', 'Application menu')}
							>
								<Menu strokeWidth={1.5} />
							</Button>
						} />
						<TooltipContent side="bottom">{t('navigationBar.applicationMenu', 'Application menu')}</TooltipContent>
					</Tooltip>
				) : null}
				{leftButtons.map((button) => (
					<AppNavigationBarButton key={button.id} button={button} />
				))}
			</NavigationBarLeftContainer>
			<div className="flex-1" />
			{rightButtons.length > 0 ? (
				<NavigationBarRightContainer className={IS_MAC ? 'mr-3' : undefined}>
					{rightButtons.map((button) => (
						<AppNavigationBarButton key={button.id} button={button} />
					))}
				</NavigationBarRightContainer>
			) : null}
			{!IS_MAC ? <WindowControls isMaximized={isMaximized} /> : null}
		</NavigationBarContainer>
	);
}
