import type { CSSProperties, ReactElement } from 'react';
import { PanelRight } from '@kucedr/icons';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function Collapse({
	label,
	controls,
	hidden,
	className,
	onToggle,
}: {
	readonly label: string;
	readonly controls: string;
	readonly hidden: boolean;
	readonly className?: string;
	readonly onToggle: () => void;
}): ReactElement {
	return (
		<Button
			type="button"
			variant="ghost"
			size="icon"
			aria-label={label}
			aria-controls={controls}
			aria-expanded={!hidden}
			title={label}
			className={cn(
				hidden
					? 'size-8 rounded-full'
					: 'size-8 shrink-0 rounded-full text-muted-foreground hover:text-foreground aria-expanded:bg-transparent aria-expanded:text-muted-foreground aria-expanded:hover:bg-muted aria-expanded:hover:text-foreground dark:aria-expanded:hover:bg-muted/50',
				className
			)}
			style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
			onClick={onToggle}
		>
			<PanelRight className="size-4" strokeWidth={1.8} />
		</Button>
	);
}
