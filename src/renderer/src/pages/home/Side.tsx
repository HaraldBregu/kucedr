import type { ComponentProps, CSSProperties, ReactElement, ReactNode } from 'react';
import { X } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { NavigationBarContainer } from '@/components/app/navigationbar/NavigationBarContainer';
import { Button } from '@/components/ui/button';
import { ResizableHandle, ResizablePanel } from '@/components/ui/resizable';

// A container at the right of a task or channel page, with its own navigation bar and a divider before it.
export function SidePanel({
	id,
	title,
	resize,
	onClose,
	children,
	...panel
}: {
	readonly id: 'home-task' | 'home-history';
	readonly title: string;
	// What the divider is called.
	readonly resize: string;
	readonly onClose?: () => void;
	readonly children: ReactNode;
} & Pick<ComponentProps<typeof ResizablePanel>, 'minSize' | 'defaultSize' | 'groupResizeBehavior'>): ReactElement {
	const { t } = useTranslation();
	return (
		<>
			<ResizableHandle aria-label={resize} />
			<ResizablePanel id={id} {...panel} className="min-w-0">
				<section id={id === 'home-task' ? 'task-panel' : 'history-panel'} aria-label={title} className="relative flex h-full flex-col bg-background text-foreground">
					<NavigationBarContainer className="gap-1 px-2.5">
						<span className="min-w-0 flex-1 truncate px-1.5 text-sm font-medium">{title}</span>
						{onClose && (
							<Button
								type="button"
								variant="ghost"
								size="icon"
								aria-label={t('common.close', 'Close')}
								title={t('common.close', 'Close')}
								className="size-8 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
								style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
								onClick={onClose}
							>
								<X className="size-4" />
							</Button>
						)}
					</NavigationBarContainer>
					<div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2.5 pb-4">{children}</div>
				</section>
			</ResizablePanel>
		</>
	);
}
