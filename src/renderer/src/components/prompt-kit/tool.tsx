'use client';

import { createElement, useState, type CSSProperties, type ElementType, type ReactNode } from 'react';
import {
	Archive,
	AudioLines,
	Bookmark,
	BookmarkX,
	BookOpen,
	Bot,
	CalendarCheck,
	CalendarCog,
	CalendarDays,
	CalendarSync,
	CalendarX,
	Camera,
	Check,
	CircleX,
	Code,
	Compass,
	Cpu,
	FileCode,
	FileDiff,
	FilePen,
	FilePlus,
	FileText,
	Fingerprint,
	Globe,
	Image,
	KeyRound,
	Link,
	ListChecks,
	LoaderCircle,
	Mail,
	MessageCircleQuestion,
	Mic,
	Monitor,
	MousePointer2,
	Redo2,
	Rocket,
	ScrollText,
	Search,
	ShieldCheck,
	Smile,
	Sparkles,
	SquareTerminal,
	Undo2,
	UserPen,
	UserRound,
	Video,
	Wrench,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { useNow } from '@/components/hooks/use-now';
import { cn } from '@/lib/utils';
import { formatDuration } from './duration';
import { McpIcon } from './mcp';
import { PlanStop } from './plan';
import { estimateTokens } from './tokens';

export type ToolPart = {
	type: string;
	state: 'input-streaming' | 'input-available' | 'output-available' | 'output-error';
	status?: 'ok' | 'error' | 'blocked' | 'rejected';
	displayName?: string;
	serviceKind?: string;
	serviceId?: string;
	iteration?: number;
	input?: unknown;
	inputText?: string;
	output?: unknown;
	outputText?: string;
	durationMs?: number;
	toolCallId?: string;
	errorText?: string;
	outputTokens?: number;
	startedAtMs?: number;
};

export type ToolProps = {
	toolPart: ToolPart;
	label?: string;
	summary?: string;
	verb?: string;
	result?: ReactNode;
	defaultOpen?: boolean;
	hideIcon?: boolean;
	className?: string;
	style?: CSSProperties;
};

function isRecord(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function formatValue(value: unknown): string {
	if (value === null) return 'null';
	if (value === undefined) return 'undefined';
	if (typeof value === 'string') return value;
	if (typeof value === 'object') return JSON.stringify(value, null, 2);
	return String(value);
}

const TOOL_ICONS: Record<string, ElementType<{ className?: string }>> = {
	read: FileText,
	write: FilePlus,
	edit: FilePen,
	patch: FileDiff,
	undo: Undo2,
	redo: Redo2,
	plan: ListChecks,
	plan_step: ListChecks,
	bash: SquareTerminal,
	process: Cpu,
	search_web: Search,
	fetch_web_page: Globe,
	use_web_browser: Compass,
	use_computer: MousePointer2,
	create_image: Image,
	create_video: Video,
	create_sound: AudioLines,
	create_task: CalendarSync,
	create_schedule: CalendarSync,
	update_task: CalendarCog,
	update_schedule: CalendarCog,
	delete_task: CalendarX,
	delete_schedule: CalendarX,
	list_tasks: CalendarDays,
	list_schedules: CalendarDays,
	get_schedule: CalendarDays,
	run_task_now: CalendarCheck,
	run_schedule_now: CalendarCheck,
	remember: Bookmark,
	forget: BookmarkX,
	query_knowledge: BookOpen,
	case_captures: Archive,
	screen_entity: ShieldCheck,
	scan_link: Link,
	load_script: FileCode,
	run_script: ScrollText,
	run_plugin_script: ScrollText,
	get_identity: Fingerprint,
	update_identity: Fingerprint,
	get_soul: Smile,
	update_soul: Smile,
	get_user: UserRound,
	update_user: UserPen,
	complete_bootstrap: Rocket,
	coding: Code,
	subagent: Bot,
	subagents: Bot,
	ask: MessageCircleQuestion,
	select_screen_source: Monitor,
	request_mcp_authorization: KeyRound,
};

export function toolIcon(
	toolPart: ToolPart
): ElementType<{ className?: string; toolPart?: ToolPart }> {
	const type = toolPart.type.toLowerCase();
	if (toolPart.serviceKind === 'mcp' || type.startsWith('mcp__')) return McpIcon;
	if (TOOL_ICONS[type]) return TOOL_ICONS[type];
	if (type.includes('skill')) return Sparkles;
	if (type.includes('email')) return Mail;
	if (type.startsWith('microphone_recorder') || type.startsWith('recorder_microphone')) return Mic;
	if (type.startsWith('camera_recorder') || type.startsWith('recorder_camera')) return Camera;
	if (type.startsWith('screen_recorder') || type.startsWith('recorder_screen')) return Monitor;
	return Wrench;
}

function StatusIcon({ state }: { readonly state: ToolPart['state'] }) {
	if (state === 'output-error') {
		return <CircleX aria-label="Failed" className="size-3 shrink-0 text-destructive" />;
	}
	if (state === 'output-available') {
		return <Check aria-label="Completed" className="size-3 shrink-0 text-muted-foreground/70" />;
	}
	return (
		<LoaderCircle
			aria-label="Running"
			className="size-3 shrink-0 animate-spin text-muted-foreground"
		/>
	);
}

function ToolInput({ input }: { readonly input: unknown }) {
	if (!isRecord(input) || Object.keys(input).length === 0) return null;

	return (
		<div>
			<h4 className="mb-1 text-xs font-medium uppercase tracking-wider text-muted-foreground/70">
				Input
			</h4>
			<div className="max-h-40 overflow-auto rounded-sm bg-muted/40 px-2 py-1.5 font-mono text-xs text-muted-foreground">
				{Object.entries(input).map(([key, value]) => (
					<div key={key} className="mb-0.5 break-words last:mb-0">
						<span className="text-foreground/70">{key}:</span> <span>{formatValue(value)}</span>
					</div>
				))}
			</div>
		</div>
	);
}

function delegationResult(output: unknown): unknown {
	if (typeof output !== 'string') return output;
	try {
		return JSON.parse(output);
	} catch {
		return output;
	}
}

function DelegationOutput({ output }: { readonly output: unknown }) {
	const result = delegationResult(output);
	const outcomes = Array.isArray(result) ? result : [result];
	const statuses = outcomes.reduce<Record<string, number>>((summary, outcome) => {
		const status =
			isRecord(outcome) && typeof outcome.status === 'string' ? outcome.status : 'completed';
		summary[status] = (summary[status] ?? 0) + 1;
		return summary;
	}, {});
	const text = outcomes
		.map((outcome) => (isRecord(outcome) && typeof outcome.text === 'string' ? outcome.text : ''))
		.filter(Boolean)
		.join('\n\n');

	return (
		<div>
			<h4 className="mb-1 text-xs font-medium uppercase tracking-wider text-muted-foreground/70">
				Subagent result
			</h4>
			<div className="space-y-1.5 rounded-sm bg-muted/40 px-2 py-1.5 text-xs text-muted-foreground">
				<div className="flex flex-wrap gap-x-2 gap-y-0.5">
					{Object.entries(statuses).map(([status, count]) => (
						<span key={status}>
							{count} {status}
						</span>
					))}
				</div>
				{text && <p className="whitespace-pre-wrap text-foreground/80">{text}</p>}
			</div>
		</div>
	);
}

function DelegationTasks({ input, output }: { readonly input: unknown; readonly output: unknown }) {
	if (!isRecord(input) || !Array.isArray(input.tasks)) return null;
	const result = delegationResult(output);
	const outcomes: unknown[] = Array.isArray(result) ? result : [result];
	const rejected = output !== undefined && !Array.isArray(result) && !isRecord(result);
	const byId = new Map(
		outcomes.flatMap((outcome) =>
			isRecord(outcome) && typeof outcome.id === 'string' ? [[outcome.id, outcome]] : []
		)
	);

	return (
		<div className="mt-1 space-y-1 border-l border-border/60 pl-3" aria-label="Subagent activity">
			{input.tasks.map((task, index) => {
				const record = isRecord(task) ? task : {};
				const id = typeof record.id === 'string' ? record.id : `Subagent ${index + 1}`;
				const taskText = typeof record.task === 'string' ? record.task : '';
				const outcome = byId.get(id);
				const status = rejected
					? 'failed'
					: isRecord(outcome) && typeof outcome.status === 'string'
						? outcome.status
						: 'working';
				const failed = status === 'failed' || status === 'cancelled' || status === 'exhausted';
				return (
					<div key={id} className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
						{status === 'working' ? (
							<LoaderCircle aria-label={`${id} working`} className="size-3 shrink-0 animate-spin" />
						) : failed ? (
							<CircleX
								aria-label={`${id} ${status}`}
								className="size-3 shrink-0 text-destructive"
							/>
						) : (
							<Check aria-label={`${id} completed`} className="size-3 shrink-0" />
						)}
						<span className="shrink-0 font-medium text-foreground/80">{id}</span>
						<span className="truncate" title={taskText}>
							{taskText || status}
						</span>
						<span className="ml-auto shrink-0 text-xs capitalize text-muted-foreground/70">
							{status}
						</span>
					</div>
				);
			})}
		</div>
	);
}

function ToolOutput({ output, type }: { readonly output: unknown; readonly type: string }) {
	if (output === undefined) return null;
	if (type === 'subagent' || type === 'subagents') return <DelegationOutput output={output} />;

	return (
		<div>
			<h4 className="mb-1 text-xs font-medium uppercase tracking-wider text-muted-foreground/70">
				Output
			</h4>
			<div className="max-h-60 overflow-auto rounded-sm bg-muted/40 px-2 py-1.5 font-mono text-xs text-muted-foreground">
				<pre className="whitespace-pre-wrap">{formatValue(output)}</pre>
			</div>
		</div>
	);
}

function Tool({
	toolPart,
	label,
	summary,
	verb,
	result,
	defaultOpen = false,
	hideIcon = false,
	className,
	style,
}: ToolProps) {
	const [isOpen, setIsOpen] = useState(defaultOpen);
	const { state, toolCallId } = toolPart;
	const input = toolPart.input ?? (toolPart.inputText ? { raw: toolPart.inputText } : undefined);
	const output = toolPart.output ?? toolPart.outputText;
	const triggerLabel = label ?? toolPart.type;
	const kindIcon = toolIcon(toolPart);
	const isExecuting =
		toolPart.durationMs === undefined &&
		toolPart.startedAtMs !== undefined &&
		(state === 'input-streaming' || state === 'input-available');
	const now = useNow(isExecuting);
	const displayDurationMs =
		toolPart.durationMs ??
		(isExecuting && toolPart.startedAtMs !== undefined
			? Math.max(0, now - toolPart.startedAtMs)
			: undefined);
	const streamingTokens =
		state === 'input-streaming' ? estimateTokens(toolPart.inputText?.length ?? 0) : 0;
	const displayTokens = streamingTokens > 0 ? streamingTokens : toolPart.outputTokens;
	const tokensAreEstimated = streamingTokens > 0;

	return (
		<div
			className={cn(
				'animate-in fade-in-0 slide-in-from-bottom-1 fill-mode-backwards duration-300 overflow-hidden rounded-md',
				className
			)}
			style={style}
		>
			<Collapsible open={isOpen} onOpenChange={setIsOpen}>
				<CollapsibleTrigger
					render={
						<Button
							type="button"
							variant="ghost"
							className="p-0! h-auto w-full justify-start rounded-md bg-transparent! py-1 font-normal text-muted-foreground transition-colors hover:bg-transparent hover:text-foreground"
						>
							<div className="flex w-full min-w-0 items-center gap-2">
								{!hideIcon && (
									<span className="flex size-5 shrink-0 items-center justify-center rounded-[5px] bg-muted">
										{createElement(kindIcon, {
											className: 'size-3.5 text-muted-foreground',
											...(kindIcon === McpIcon ? { toolPart } : {}),
										})}
									</span>
								)}
								<span
									className={cn(
										'shrink-0 truncate text-sm font-medium text-foreground',
										label ? 'font-sans' : 'font-mono capitalize'
									)}
								>
									{triggerLabel}
								</span>
								{summary && <span className="min-w-0 truncate text-sm text-muted-foreground">{summary}</span>}
								<span className="ml-auto flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground">
									{state === 'output-available' && result ? (
										result
									) : (
										<>
											<StatusIcon state={state} />
											{state === 'input-streaming' || state === 'input-available'
												? verb
												: displayDurationMs !== undefined && formatDuration(displayDurationMs)}
										</>
									)}
								</span>
							</div>
						</Button>
					}
				/>
				<CollapsibleContent>
					<div className="mb-1 mt-0.5 space-y-2 rounded-md border border-border/50 bg-muted/20 p-2">
						<ToolInput input={input} />
						<ToolOutput output={output} type={toolPart.type} />

						{state === 'output-error' && toolPart.errorText && (
							<div>
								<h4 className="mb-1 text-xs font-medium uppercase tracking-wider text-destructive/80">
									Error
								</h4>
								<div className="rounded-sm bg-destructive/10 px-2 py-1.5 text-xs text-destructive">
									{toolPart.errorText}
								</div>
							</div>
						)}

						{state === 'input-streaming' && (
							<div className="text-xs text-muted-foreground">Processing tool call...</div>
						)}

						{toolCallId && (
							<div className="flex min-w-0 items-center justify-between gap-2 font-mono text-xs text-muted-foreground/60">
								<span className="truncate">{toolCallId}</span>
								{displayTokens !== undefined && displayTokens > 0 && (
									<span className="shrink-0 tabular-nums">
										{tokensAreEstimated ? '~' : ''}
										{displayTokens.toLocaleString()} tok
									</span>
								)}
							</div>
						)}
					</div>
				</CollapsibleContent>
			</Collapsible>
			{(toolPart.type === 'subagent' || toolPart.type === 'subagents') && (
				<DelegationTasks input={input} output={output} />
			)}
			{toolPart.type === 'plan' && state === 'output-available' && <PlanStop output={output} />}
		</div>
	);
}

export { Tool };
