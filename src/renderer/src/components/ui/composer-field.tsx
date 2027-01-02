import type { ReactNode } from 'react';
import { InputGroup, InputGroupAddon } from './input-group';
import { cn } from '@/lib/utils';

export function PromptInputField({
	children,
	header,
	controls,
	className,
}: {
	readonly children: ReactNode;
	readonly header?: ReactNode;
	readonly controls: ReactNode;
	readonly className?: string;
}): React.JSX.Element {
	return (
		<InputGroup
			className={cn(
				'min-h-[98px] rounded-xl bg-background! opacity-100! shadow-xs has-[[contenteditable=true]:focus-visible]:border-ring has-[[contenteditable=true]:focus-visible]:ring-3 has-[[contenteditable=true]:focus-visible]:ring-ring/50',
				className
			)}
		>
			{header ? (
				<InputGroupAddon align="block-start" className="min-w-0 flex-col items-stretch pb-0">
					{header}
				</InputGroupAddon>
			) : null}
			{children ? <div className="w-full min-w-0 flex-1 p-3">{children}</div> : null}
			<InputGroupAddon align="block-end" className="mt-auto min-w-0 pt-0">
				{controls}
			</InputGroupAddon>
		</InputGroup>
	);
}
