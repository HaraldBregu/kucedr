import { useEffect, useRef, useState, type ReactElement } from 'react';
import { ArrowDown, ArrowUp, ChevronRight, GitBranch, GitBranchPlus, GitPullRequest, Loader2 } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { GitPullRequest as PullRequest, GitRepository } from '@shared/git';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { APP_EVENTS } from '@/lib/events';
import { openExternalUrl } from '@/lib/external-links';
import { ago } from '../bots/ago';

const BRANCHES_MAX = 50;

// The branch of the folder a chat works in, with its state in a popover. With onStart, that also starts a chat in the worktree
// of another branch, which is made when there is none.
export function Branch({
	sessionId,
	busy = false,
	onStart,
}: {
	readonly sessionId: string;
	readonly busy?: boolean;
	readonly onStart?: (sessionId: string, botId?: string) => void;
}): ReactElement | null {
	const { t, i18n } = useTranslation();
	const [repository, setRepository] = useState<GitRepository>();
	const [pull, setPull] = useState<PullRequest>();
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState('');
	const [starting, setStarting] = useState(false);
	const [error, setError] = useState('');
	const shown = useRef(sessionId);

	useEffect(() => {
		if (shown.current === sessionId) return;
		shown.current = sessionId;
		setRepository(undefined);
		setOpen(false);
	}, [sessionId]);

	useEffect(() => {
		if (busy) return;
		let active = true;
		const load = (): void =>
			void window.agent
				.getRepository(sessionId)
				.then((next) => active && setRepository(next))
				.catch(() => active && setRepository(undefined));
		load();
		window.addEventListener('focus', load);
		return () => {
			active = false;
			window.removeEventListener('focus', load);
		};
	}, [sessionId, busy, open]);

	useEffect(() => {
		if (!open) return;
		let active = true;
		setPull(undefined);
		setQuery('');
		setError('');
		void window.agent
			.getPullRequest(sessionId)
			.then((next) => active && setPull(next))
			.catch(() => undefined);
		return () => {
			active = false;
		};
	}, [sessionId, open]);

	if (!repository) return null;
	const { branch, commit, upstream, ahead, behind, changed, files, worktrees } = repository;
	const label = branch ?? commit?.id ?? t('chat.git.detached');
	const name = query.trim();
	const matches = (value: string): boolean => value.toLowerCase().includes(name.toLowerCase());
	const trees = worktrees.filter((tree) => tree.branch && (matches(tree.branch) || matches(tree.folder)));
	const branches = repository.branches.filter((item) => matches(item.name) && !worktrees.some((tree) => tree.branch === item.name));
	const known = repository.branches.some((item) => item.name === name) || worktrees.some((tree) => tree.branch === name);

	const start = (target: string): void => {
		if (starting) return;
		setStarting(true);
		setError('');
		void window.agent
			.startWorktree(sessionId, target)
			.then((chat) => {
				setOpen(false);
				if (chat.botId) window.dispatchEvent(new CustomEvent(APP_EVENTS.botChat, { detail: chat }));
				// The user went on to another chat meanwhile.
				if (shown.current === sessionId) onStart?.(chat.sessionId, chat.botId);
			})
			.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : t('chat.git.failed')))
			.finally(() => setStarting(false));
	};

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<Button
					type="button"
					variant="ghost"
					size="xs"
					className="-mb-2 mt-1 min-w-0 max-w-56 shrink-0 gap-1 px-1.5 text-[10px] font-normal text-muted-foreground"
					aria-label={t('chat.git.open', { branch: label })}
				>
					<GitBranch aria-hidden="true" />
					<span className="min-w-0 truncate">{label}</span>
					{changed > 0 && <span className="shrink-0" title={t('chat.git.changed', { count: changed })}>● {changed}</span>}
					{ahead > 0 && <span className="shrink-0" title={t('chat.git.ahead', { count: ahead })}>↑ {ahead}</span>}
					{behind > 0 && <span className="shrink-0" title={t('chat.git.behind', { count: behind })}>↓ {behind}</span>}
				</Button>
			</PopoverTrigger>
			<PopoverContent align="start" side="top" className="flex max-h-[min(32rem,var(--radix-popover-content-available-height))] w-80 flex-col p-0 text-xs">
				<div className="flex shrink-0 flex-col gap-1.5 p-3">
					<div className="flex min-w-0 items-baseline gap-1.5">
						<span className="max-w-[45%] shrink-0 truncate font-medium">{repository.name}</span>
						<span className="min-w-0 truncate text-muted-foreground">
							{label}
							{upstream && ` → ${upstream}`}
						</span>
					</div>
					{commit && (
						<div className="flex min-w-0 gap-1.5 text-muted-foreground">
							<span className="min-w-0 truncate" title={commit.title}>{commit.title}</span>
							<span className="shrink-0">· {ago(commit.at, i18n.language)}</span>
						</div>
					)}
					{(ahead > 0 || behind > 0) && (
						<div className="flex flex-wrap gap-x-3 text-muted-foreground">
							{ahead > 0 && <span className="flex items-center gap-1"><ArrowUp aria-hidden="true" className="size-3" />{t('chat.git.ahead', { count: ahead })}</span>}
							{behind > 0 && <span className="flex items-center gap-1"><ArrowDown aria-hidden="true" className="size-3" />{t('chat.git.behind', { count: behind })}</span>}
						</div>
					)}
					{pull && (
						<Button type="button" variant="ghost" size="xs" className="-ml-1.5 min-w-0 justify-start gap-1.5 px-1.5 font-normal" onClick={() => void openExternalUrl(pull.url)}>
							<GitPullRequest aria-hidden="true" />
							<span className="min-w-0 truncate">#{pull.number} {pull.title}</span>
							<span className="shrink-0 text-muted-foreground">
								· {t(`chat.git.pull.${pull.state}`)}
								{pull.checks && `, ${t(`chat.git.checks.${pull.checks}`)}`}
							</span>
						</Button>
					)}
					{changed > 0 ? (
						<Collapsible>
							<CollapsibleTrigger render={<Button type="button" variant="ghost" size="xs" className="group -ml-1.5 gap-1 px-1.5 font-normal" />}>
								<ChevronRight aria-hidden="true" className="transition-transform group-data-panel-open:rotate-90" />
								{t('chat.git.changed', { count: changed })}
							</CollapsibleTrigger>
							<CollapsibleContent className="max-h-32 overflow-y-auto">
								<ul className="text-muted-foreground">
									{files.map((file) => <li key={file} className="truncate" title={file}>{file}</li>)}
									{changed > files.length && <li>{t('chat.git.more', { count: changed - files.length })}</li>}
								</ul>
							</CollapsibleContent>
						</Collapsible>
					) : (
						<span className="text-muted-foreground">{t('chat.git.clean')}</span>
					)}
				</div>
				{onStart && commit && (
					<Command shouldFilter={false} className="h-auto min-h-0 flex-1 rounded-none border-t bg-transparent">
						<CommandInput value={query} onValueChange={setQuery} placeholder={t('chat.git.find')} aria-label={t('chat.git.find')} disabled={starting} />
						<CommandList className="max-h-none min-h-0 flex-1">
							{trees.length > 0 && (
								<CommandGroup heading={t('chat.git.worktrees')}>
									{trees.map((tree) => (
										<CommandItem key={tree.folder} value={`tree:${tree.folder}`} disabled={starting || tree.current} title={tree.folder} onSelect={() => start(tree.branch!)}>
											<GitBranch aria-hidden="true" className="size-3.5" />
											<span className="max-w-[60%] shrink-0 truncate">{tree.branch}</span>
											<span className="min-w-0 truncate text-muted-foreground">{tree.current ? t('chat.git.current') : tree.folder.split(/[\\/]/).pop()}</span>
										</CommandItem>
									))}
								</CommandGroup>
							)}
							{branches.length > 0 && (
								<CommandGroup heading={t('chat.git.branches')}>
									{branches.slice(0, BRANCHES_MAX).map((item) => (
										<CommandItem key={item.name} value={`branch:${item.name}`} disabled={starting} onSelect={() => start(item.name)}>
											<GitBranchPlus aria-hidden="true" className="size-3.5" />
											<span className="min-w-0 truncate">{item.name}</span>
											{item.remote && <span className="shrink-0 text-muted-foreground">{item.remote}</span>}
										</CommandItem>
									))}
									{branches.length > BRANCHES_MAX && <p className="px-2 py-1.5 text-muted-foreground">{t('chat.git.more', { count: branches.length - BRANCHES_MAX })}</p>}
								</CommandGroup>
							)}
							{name && !known && (
								<CommandGroup>
									<CommandItem value="create" disabled={starting} onSelect={() => start(name)}>
										<GitBranchPlus aria-hidden="true" className="size-3.5" />
										<span className="min-w-0 truncate">{t('chat.git.create', { branch: name })}</span>
									</CommandItem>
								</CommandGroup>
							)}
						</CommandList>
						<div className="shrink-0 border-t px-3 py-2 text-muted-foreground">
							{error ? (
								<p role="alert" className="break-words text-destructive">{error}</p>
							) : starting ? (
								<p role="status" className="flex items-center gap-1.5"><Loader2 aria-hidden="true" className="size-3 animate-spin" />{t('chat.git.starting')}</p>
							) : (
								<p>{t('chat.git.hint')}</p>
							)}
						</div>
					</Command>
				)}
			</PopoverContent>
		</Popover>
	);
}
