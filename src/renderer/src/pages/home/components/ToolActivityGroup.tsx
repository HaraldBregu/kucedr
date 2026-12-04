import { useState, type ReactElement } from 'react';
import { ChevronRight, CircleCheck, LoaderCircle } from 'lucide-react';
import { useNow } from '@/components/hooks/use-now';
import { Tool } from '@/components/prompt-kit/tool';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';
import type { AgentToolPart } from '../context';
import { isToolRunning, toolActivityLabel, toolPartLabel } from './tool-label';

function elapsedLabel(ms: number): string {
	const seconds = Math.max(1, Math.round(ms / 1000));
	return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
}

function clock(ms: number): string {
	const seconds = Math.floor(Math.max(0, ms) / 1000);
	return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function ToolActivityGroup({
	tools,
	isActive = false,
	startedAtMs,
	completedAtMs,
	className,
}: {
	readonly tools: readonly AgentToolPart[];
	readonly isActive?: boolean;
	readonly startedAtMs?: number;
	readonly completedAtMs?: number;
	readonly className?: string;
}): ReactElement {
	const [isOpen, setIsOpen] = useState(false);
	const running = tools.filter(isToolRunning);
	const isBusy = isActive || running.length > 0;
	const now = useNow(isBusy, 1000);
	const step = running.length > 0 ? tools.indexOf(running[running.length - 1]) + 1 : tools.length;
	const label = running.length > 0 ? toolActivityLabel(running[running.length - 1]) : 'Churning…';
	const totalMs =
		startedAtMs !== undefined && completedAtMs !== undefined
			? completedAtMs - startedAtMs
			: tools.reduce((total, tool) => total + (tool.durationMs ?? 0), 0);
	const steps = (
		<div className="ml-1.5 flex flex-col gap-0.5 border-l-2 border-border pl-3">
			{tools.map((tool) => (
				<Tool key={tool.toolCallId} toolPart={tool} label={toolPartLabel(tool)} className="mt-0" />
			))}
		</div>
	);

	if (isBusy) {
		return (
			<div className={cn('flex w-full max-w-2xl flex-col gap-2', className)}>
				<div
					role="status"
					className="flex w-fit max-w-full items-center gap-2 rounded-lg bg-muted px-2.5 py-1.5 text-sm"
				>
					<LoaderCircle className="size-3.5 shrink-0 animate-spin text-muted-foreground motion-reduce:animate-none" />
					<span className="truncate font-medium">{label}</span>
					<span className="shrink-0 text-muted-foreground">
						step {step} of {tools.length}
					</span>
					{startedAtMs !== undefined && (
						<span className="ml-2 shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
							{clock(now - startedAtMs)}
						</span>
					)}
				</div>
				{steps}
			</div>
		);
	}

	return (
		<Collapsible
			open={isOpen}
			onOpenChange={setIsOpen}
			className={cn('flex w-full max-w-2xl flex-col gap-2', className)}
		>
			<CollapsibleTrigger
				render={
					<Button
						type="button"
						variant="ghost"
						className="p-0! h-auto w-fit justify-start gap-2 rounded-md bg-transparent! py-1 font-normal text-muted-foreground transition-colors hover:bg-transparent hover:text-foreground"
					>
						<CircleCheck className="size-4 shrink-0 text-success" />
						<span className="truncate text-sm">
							Finished in <span className="font-semibold text-foreground">{elapsedLabel(totalMs)}</span>
							{` · ${tools.length} ${tools.length === 1 ? 'step' : 'steps'}`}
						</span>
						<ChevronRight
							className={cn('size-3.5 shrink-0 transition-transform', isOpen && 'rotate-90')}
						/>
					</Button>
				}
			/>
			<CollapsibleContent>{steps}</CollapsibleContent>
		</Collapsible>
	);
}
