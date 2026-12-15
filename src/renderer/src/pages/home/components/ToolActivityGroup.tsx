import { useState, type ReactElement } from 'react';
import { Bookmark, Check, ChevronRight, CircleCheck, LoaderCircle } from 'lucide-react';
import { useNow } from '@/components/hooks/use-now';
import { Tool } from '@/components/prompt-kit/tool';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';
import type { AgentToolPart } from '../context';
import { Command } from './Command';
import {
	isToolRunning,
	toolActivityLabel,
	toolName,
	toolResult,
	toolSummary,
	toolVerb,
} from './tool-label';

function elapsedLabel(ms: number): string {
	const seconds = Math.max(1, Math.round(ms / 1000));
	return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
}

function clock(ms: number): string {
	const seconds = Math.floor(Math.max(0, ms) / 1000);
	return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function Step({ tool }: { readonly tool: AgentToolPart }): ReactElement {
	if (tool.type === 'bash') return <Command tool={tool} />;
	if (tool.type === 'memory' && (tool.input as { action?: unknown } | null | undefined)?.action === 'remember') {
		return (
			<div className="mb-1 mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
				{isToolRunning(tool) ? (
					<LoaderCircle className="size-3 animate-spin" />
				) : (
					<Bookmark className="size-3" />
				)}
				{isToolRunning(tool) ? 'Saving to memory…' : `Saved to memory: ${toolSummary(tool) ?? ''}`}
			</div>
		);
	}
	const result = toolResult(tool);
	return (
		<Tool
			toolPart={tool}
			label={toolName(tool)}
			summary={toolSummary(tool)}
			verb={toolVerb(tool)}
			result={
				result?.text ? (
					<>
						<Check aria-label="Completed" className="size-3" />
						{result.text}
					</>
				) : result ? (
					<>
						{result.added !== undefined && <span>+{result.added}</span>}
						{result.removed !== undefined && <span>−{result.removed}</span>}
					</>
				) : undefined
			}
			className="mt-0"
		/>
	);
}

export function ToolActivityGroup({
	tools,
	isActive = false,
	startedAtMs,
	completedAtMs,
	stepsOnly = false,
	className,
}: {
	readonly tools: readonly AgentToolPart[];
	readonly isActive?: boolean;
	readonly startedAtMs?: number;
	readonly completedAtMs?: number;
	// Only the steps, for a reply whose own header already shows the progress.
	readonly stepsOnly?: boolean;
	readonly className?: string;
}): ReactElement {
	const [isOpen, setIsOpen] = useState(false);
	const running = tools.filter(isToolRunning);
	const isBusy = isActive || running.length > 0;
	const now = useNow(isBusy, 1000);
	const current = running[running.length - 1];
	const step = current ? tools.indexOf(current) + 1 : tools.length;
	const label = current ? toolActivityLabel(current) : 'Thinking…';
	const totalMs =
		startedAtMs !== undefined && completedAtMs !== undefined
			? completedAtMs - startedAtMs
			: tools.reduce((total, tool) => total + (tool.durationMs ?? 0), 0);
	const steps = (
		<div className="mb-2.5 ml-1.5 flex flex-col border-l-2 border-border pl-3">
			{tools.map((tool) => (
				<Step key={tool.toolCallId} tool={tool} />
			))}
		</div>
	);

	if (stepsOnly) return steps;
	if (isBusy) {
		return (
			<div className={cn('flex w-full max-w-2xl flex-col', className)}>
				<div
					role="status"
					className="mb-2 flex w-fit max-w-full items-center gap-2 rounded-[10px] bg-muted py-1.5 pl-2 pr-2.5 text-13"
				>
					<LoaderCircle className="size-3 shrink-0 animate-spin text-muted-foreground motion-reduce:animate-none" />
					<span className="truncate font-medium">{label}</span>
					<span className="shrink-0 opacity-75">
						step {step} of {tools.length}
					</span>
					{startedAtMs !== undefined && (
						<span className="ml-2 shrink-0 font-mono text-xs tabular-nums">{clock(now - startedAtMs)}</span>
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
			className={cn('-mb-2 flex w-full max-w-2xl flex-col', className)}
		>
			<CollapsibleTrigger
				render={
					<Button
						type="button"
						variant="ghost"
						className="h-auto w-fit justify-start gap-2 rounded-[10px] bg-transparent! py-1.5 pl-0.5 pr-2.5 text-13 font-normal text-muted-foreground transition-colors hover:bg-transparent hover:text-foreground"
					>
						<CircleCheck className="size-4 shrink-0" />
						<span>
							Finished in <span className="font-semibold text-foreground">{elapsedLabel(totalMs)}</span>
						</span>
						<span>· {tools.length} {tools.length === 1 ? 'step' : 'steps'}</span>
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
