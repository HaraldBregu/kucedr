import type { ReactElement } from 'react';
import { Check, CircleX, LoaderCircle, SquareTerminal } from 'lucide-react';
import { formatDuration } from '@/components/prompt-kit/duration';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import type { AgentToolPart } from '../context';
import { commandOutput, isToolRunning, toolSummary } from './tool-label';

export function Command({ tool }: { readonly tool: AgentToolPart }): ReactElement {
	const running = isToolRunning(tool);
	const lines = commandOutput(tool).trimEnd().split('\n').slice(-8);

	return (
		<Collapsible className="my-1.5 overflow-hidden rounded-[10px] border border-border">
			<CollapsibleTrigger className="flex w-full min-w-0 items-center gap-2 bg-muted/40 px-2.5 py-1.5 text-left text-sm">
				<span className="flex size-5 shrink-0 items-center justify-center rounded-[5px] bg-muted">
					<SquareTerminal className="size-3.5 text-muted-foreground" />
				</span>
				<span className="shrink-0 font-medium">Execute command</span>
				<span className="min-w-0 truncate font-mono text-xs text-muted-foreground">{toolSummary(tool)}</span>
				<span className="ml-auto flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground">
					{running ? (
						<>
							<LoaderCircle aria-label="Running" className="size-3 animate-spin" />
							Running
						</>
					) : tool.state === 'output-error' ? (
						<>
							<CircleX aria-label="Failed" className="size-3 text-destructive" />
							Failed
						</>
					) : (
						<>
							<Check aria-label="Completed" className="size-3" />
							{tool.durationMs !== undefined && formatDuration(tool.durationMs)}
						</>
					)}
				</span>
			</CollapsibleTrigger>
			<CollapsibleContent>
				<pre className="whitespace-pre-wrap border-t border-border bg-code px-2.5 py-2 font-mono text-[11.5px] leading-[1.55] text-code-foreground">
					{running ? (
						<span className="inline-block h-3 w-1.5 animate-caret bg-code-foreground align-[-2px]" />
					) : (
						(tool.errorText ?? lines.join('\n')) || ' '
					)}
				</pre>
			</CollapsibleContent>
		</Collapsible>
	);
}
