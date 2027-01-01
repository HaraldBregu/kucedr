import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Copy, Minus, Square, X } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { NavigationBarRightContainer } from '../NavigationBarRightContainer';
import { useWindowState } from '../hooks/useWindowState';

const btnBase =
	'flex items-center justify-center h-full w-[46px] text-foreground hover:bg-muted hover:text-foreground dark:hover:bg-muted/50 active:bg-muted transition-colors duration-100';

interface WindowControlsProps {
	readonly isMaximized?: boolean;
}

export function WindowControls({ isMaximized }: WindowControlsProps) {
	const { t } = useTranslation();
	const { isFullScreen } = useWindowState();
	const maximizeLabel = t(isFullScreen ? 'navigationBar.exitFullScreen' : isMaximized ? 'navigationBar.restore' : 'navigationBar.maximize');

	return (
		<NavigationBarRightContainer>
			<Tooltip>
				<TooltipTrigger render={
					<button
						type="button"
						onClick={() => window.win?.minimize()}
						className={btnBase}
						aria-label={t('navigationBar.minimize')}
					>
						<Minus className="h-[13px] w-[13px]" />
					</button>
				} />
				<TooltipContent side="bottom">{t('navigationBar.minimize')}</TooltipContent>
			</Tooltip>

			{isMaximized === undefined && !isFullScreen ? null : (
				<Tooltip>
					<TooltipTrigger render={
						<button
							type="button"
							onClick={() => window.win?.maximize()}
							className={btnBase}
							aria-label={maximizeLabel}
						>
							{isFullScreen || isMaximized ? (
								<Copy className="h-[11px] w-[11px]" />
							) : (
								<Square className="h-[11px] w-[11px]" />
							)}
						</button>
					} />
					<TooltipContent side="bottom">{maximizeLabel}</TooltipContent>
				</Tooltip>
			)}

			<Tooltip>
				<TooltipTrigger render={
					<button
						type="button"
						onClick={() => window.win?.close()}
						className="flex items-center justify-center h-full w-[46px] text-foreground hover:bg-[#e81123] hover:text-white active:bg-[#c42b1c] active:text-white transition-colors duration-100"
						aria-label={t('navigationBar.close')}
					>
						<X className="h-[13px] w-[13px]" />
					</button>
				} />
				<TooltipContent side="bottom">{t('navigationBar.close')}</TooltipContent>
			</Tooltip>
		</NavigationBarRightContainer>
	);
}
