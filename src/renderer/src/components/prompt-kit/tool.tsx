'use client';

import { createElement, useState, type CSSProperties, type ElementType, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
	AudioLines,
	AppWindow,
	Bookmark,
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
	FileDiff,
	FilePen,
	FilePlus,
	FileText,
	Globe,
	Image,
	KeyRound,
	LoaderCircle,
	Mail,
	MessageCircleQuestion,
	Mic,
	Monitor,
	ScrollText,
	Search,
	Sparkles,
	SquareTerminal,
	UserRound,
	Video,
	Wrench,
} from '@kucedr/icons';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';
import { formatDuration } from './duration';
import { McpIcon } from './mcp';
import { estimateTokens } from './tokens';
import { mainCall } from '@shared/main_call';
import { unwrap } from '@shared/unwrap';
import type { AgentSubagentProgress } from '@shared/agent_types';
import { toolActivityLabel } from '@/pages/home/components/tool-label';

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
	// Each subagent of a running subagent call, by task id.
	progress?: Readonly<Record<string, AgentSubagentProgress>>;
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
	bash: SquareTerminal,
	process: Cpu,
	search_web: Search,
	fetch_web_page: Globe,
	use_web_browser: Compass,
	task: CalendarSync,
	create_schedule: CalendarSync,
	update_schedule: CalendarCog,
	delete_schedule: CalendarX,
	list_schedules: CalendarDays,
	get_schedule: CalendarDays,
	run_schedule_now: CalendarCheck,
	memory: Bookmark,
	knowledge: BookOpen,
	run_plugin_script: ScrollText,
	application: AppWindow,
	profile: UserRound,
	messages: Mail,
	coding: Code,
	bot: Bot,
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
	if (type === 'media') {
		const kind = (toolPart.input as { kind?: unknown } | null | undefined)?.kind;
		return kind === 'video' ? Video : kind === 'sound' ? AudioLines : Image;
	}
	if (type === 'application') {
		const input = toolPart.input as { action?: unknown; source?: unknown } | null | undefined;
		if (String(input?.action).startsWith('script_')) return ScrollText;
		if (String(input?.action).startsWith('record_'))
			return input?.source === 'microphone' ? Mic : input?.source === 'camera' ? Camera : Monitor;
		return AppWindow;
	}
	return Wrench;
}

function StatusIcon({ state }: { readonly state: ToolPart['state'] }) {
	const { t } = useTranslation();
	if (state === 'output-error') {
		return <CircleX aria-label={t('chat.tool.failed', 'Failed')} className="size-3 shrink-0 text-destructive" />;
	}
	if (state === 'output-available') {
		return <Check aria-label={t('chat.tool.completed', 'Completed')} className="size-3 shrink-0 text-muted-foreground/70" />;
	}
	return (
		<LoaderCircle
			aria-label={t('chat.tool.running', 'Running')}
			className="size-3 shrink-0 animate-spin text-muted-foreground"
		/>
	);
}

function ToolInput({ input }: { readonly input: unknown }) {
	const { t } = useTranslation();
	if (!isRecord(input) || Object.keys(input).length === 0) return null;

	return (
		<div>
			<h4 className="mb-1 text-xs font-medium uppercase tracking-wider text-muted-foreground/70">
				{t('chat.tool.input', 'Input')}
			</h4>
			<div className="max-h-40 overflow-auto font-mono text-xs text-muted-foreground">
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
	const { t } = useTranslation();
	const result = delegationResult(output);
	const outcomes = Array.isArray(result) ? result : [result];
	const statuses = outcomes.reduce<Record<string, number>>((summary, outcome) => {
		const status =
			isRecord(outcome) && typeof outcome.status === 'string' ? outcome.status : 'completed';
		summary[status] = (summary[status] ?? 0) + 1;
		return summary;
	}, {});
	const text = outcomes
		.map((outcome) => (isRecord(outcome) && typeof outcome.text === 'string' ? unwrap(outcome.text) : ''))
		.filter(Boolean)
		.join('\n\n');

	return (
		<div>
			<h4 className="mb-1 text-xs font-medium uppercase tracking-wider text-muted-foreground/70">
				{t('chat.tool.subagentResult', 'Subagent result')}
			</h4>
			<div className="space-y-1.5 text-xs text-muted-foreground">
				<div className="flex flex-wrap gap-x-2 gap-y-0.5">
					{Object.entries(statuses).map(([status, count]) => (
						<span key={status}>
							{count} {t(`chat.tool.statuses.${status}`, { defaultValue: status })}
						</span>
					))}
				</div>
				{text && <p className="whitespace-pre-wrap text-foreground/80">{text}</p>}
			</div>
		</div>
	);
}

function DelegationTasks({
	input,
	output,
	progress,
}: {
	readonly input: unknown;
	readonly output: unknown;
	readonly progress?: ToolPart['progress'];
}) {
	const { t } = useTranslation();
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
		<div className="mt-1 space-y-1 border-l border-border/60 pl-3" aria-label={t('chat.tool.subagentActivity', 'Subagent activity')}>
			{input.tasks.map((task, index) => {
				const record = isRecord(task) ? task : {};
				const id = typeof record.id === 'string' ? record.id : t('chat.tool.subagentNumber', { number: index + 1, defaultValue: 'Subagent {{number}}' });
				const taskText = typeof record.task === 'string' ? record.task : '';
				const outcome = byId.get(id);
				const live: AgentSubagentProgress | undefined = progress?.[id];
				const status = rejected
					? 'failed'
					: isRecord(outcome) && typeof outcome.status === 'string'
						? outcome.status
						: (live?.status ?? 'working');
				const label = t(`chat.tool.statuses.${status}`, { defaultValue: status });
				// While it works, what it is doing now and how many tool calls it made so far.
				const activity =
					status === 'working' && live
						? [
								live.tool &&
									toolActivityLabel({ toolCallId: '', type: mainCall(live.tool, {}).name, state: 'input-available' }, t),
								live.toolCalls > 0 && t('chat.tool.subagentCalls', { count: live.toolCalls }),
							]
								.filter(Boolean)
								.join(' · ')
						: '';
				const failed = status === 'failed' || status === 'cancelled' || status === 'exhausted';
				return (
					<div key={id} className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
						{status === 'working' ? (
							<LoaderCircle aria-label={`${id} ${label}`} className="size-3 shrink-0 animate-spin" />
						) : failed ? (
							<CircleX
								aria-label={`${id} ${label}`}
								className="size-3 shrink-0 text-destructive"
							/>
						) : (
							<Check aria-label={`${id} ${t('chat.tool.statuses.completed', 'completed')}`} className="size-3 shrink-0" />
						)}
						<span className="shrink-0 font-medium text-foreground/80">{id}</span>
						<span className="truncate" title={taskText}>
							{taskText || label}
						</span>
						<span className="ml-auto shrink-0 text-xs text-muted-foreground/70">
							{activity || <span className="capitalize">{label}</span>}
						</span>
					</div>
				);
			})}
		</div>
	);
}

function ToolOutput({ output, type }: { readonly output: unknown; readonly type: string }) {
	const { t } = useTranslation();
	if (output === undefined) return null;
	if (type === 'subagent' || type === 'subagents') return <DelegationOutput output={output} />;

	return (
		<div>
			<h4 className="mb-1 text-xs font-medium uppercase tracking-wider text-muted-foreground/70">
				{t('chat.tool.output', 'Output')}
			</h4>
			<div className="max-h-60 overflow-auto font-mono text-xs text-muted-foreground">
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
	const { t } = useTranslation();
	const [isOpen, setIsOpen] = useState(defaultOpen);
	const { state, toolCallId } = toolPart;
	const input = toolPart.input ?? (toolPart.inputText ? { raw: toolPart.inputText } : undefined);
	const output = toolPart.output ?? toolPart.outputText;
	const triggerLabel = label ?? toolPart.type;
	const kindIcon = toolIcon(toolPart);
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
									<span className="flex size-5 shrink-0 items-center justify-center">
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
												: toolPart.durationMs !== undefined && formatDuration(toolPart.durationMs)}
										</>
									)}
								</span>
							</div>
						</Button>
					}
				/>
				<CollapsibleContent>
					<div className="mb-1 mt-0.5 space-y-2 rounded-md bg-muted/50 p-2.5">
						<ToolInput input={input} />
						{(state !== 'output-error' || formatValue(output) !== toolPart.errorText) && (
							<ToolOutput output={output} type={toolPart.type} />
						)}

						{state === 'output-error' && toolPart.errorText && (
							<div>
								<h4 className="mb-1 text-xs font-medium uppercase tracking-wider text-destructive/80">
									{t('chat.tool.error', 'Error')}
								</h4>
								<div className="text-xs text-destructive">
									{toolPart.errorText}
								</div>
							</div>
						)}

						{state === 'input-streaming' && (
							<div className="text-xs text-muted-foreground">{t('chat.tool.processing', 'Processing tool call...')}</div>
						)}

						{toolCallId && (
							<div className="flex min-w-0 items-center justify-between gap-2 font-mono text-xs text-muted-foreground/60">
								<span className="truncate">{toolCallId}</span>
								{displayTokens !== undefined && displayTokens > 0 && (
									<span className="shrink-0 tabular-nums">
										{tokensAreEstimated ? '~' : ''}
										{t('chat.tool.tokens', { tokens: displayTokens.toLocaleString(), defaultValue: '{{tokens}} tok' })}
									</span>
								)}
							</div>
						)}
					</div>
				</CollapsibleContent>
			</Collapsible>
			{(toolPart.type === 'subagent' || toolPart.type === 'subagents') && (
				<DelegationTasks input={input} output={output} progress={toolPart.progress} />
			)}
		</div>
	);
}

export { Tool };
