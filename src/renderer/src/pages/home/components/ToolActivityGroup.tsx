import { memo, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronRight, CircleCheck, CircleX, LoaderCircle } from '@kucedr/icons';
import { useNow } from '@/components/hooks/use-now';
import { Tool } from '@/components/prompt-kit/tool';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';
import type { AgentToolPart } from '../context';
import {
	commandOutput,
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

const Step = memo(function Step({ tool }: { readonly tool: AgentToolPart }): ReactElement {
	const { t } = useTranslation();
	const result = toolResult(tool, t);
	return (
		<Tool
			toolPart={
				tool.type === 'bash' && tool.state === 'output-available'
					? { ...tool, output: commandOutput(tool) || undefined, outputText: undefined }
					: tool
			}
			label={toolName(tool, t)}
			summary={toolSummary(tool)}
			verb={toolVerb(tool, t)}
			result={
				result?.text ? (
					<>
						{result.failed ? (
							<CircleX aria-label={t('chat.tool.failed', 'Failed')} className="size-3 text-destructive" />
						) : (
							<Check aria-label={t('chat.tool.completed', 'Completed')} className="size-3" />
						)}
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
});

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
	const { t } = useTranslation();
	const [isOpen, setIsOpen] = useState(false);
	const running = tools.filter(isToolRunning);
	const isBusy = isActive || running.length > 0;
	const now = useNow(isBusy, 1000);
	const current = running[running.length - 1];
	const step = current ? tools.indexOf(current) + 1 : tools.length;
	const label = current ? toolActivityLabel(current, t) : t('chat.status.thinkingNow', 'Thinking…');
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
						{t('toolActivity.step', { step, total: tools.length, defaultValue: 'step {{step}} of {{total}}' })}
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
						className="h-auto w-fit justify-start gap-2 rounded-[10px] bg-transparent! py-1.5 pl-0 pr-2.5 text-13 font-normal text-muted-foreground transition-colors hover:bg-transparent hover:text-foreground"
					>
						<CircleCheck className="-ml-[3px] size-4.5 shrink-0" />
						<span>
							{t('toolActivity.finishedIn', 'Finished in')} <span className="font-semibold text-foreground">{elapsedLabel(totalMs)}</span>
						</span>
						<span>· {t('toolActivity.steps', { count: tools.length, defaultValue: '{{count}} steps' })}</span>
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
