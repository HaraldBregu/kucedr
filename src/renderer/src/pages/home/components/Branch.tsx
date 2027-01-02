import { useEffect, useRef, useState, type ReactElement } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, FolderPlus, GitBranch, GitBranchPlus, GitPullRequest, Loader2, RefreshCw } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { GitPullRequest as PullRequest, GitRepository } from '@shared/git';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { APP_EVENTS } from '@/lib/events';
import { openExternalUrl } from '@/lib/external-links';
import { ago } from '../bots/ago';
import { keepUnsent } from '../bots/keep';
import { Lines } from './Lines';

const BRANCHES_MAX = 50;

type Kind = 'branch' | 'worktree';
type Action = 'add' | 'commit' | 'fetch' | 'pull' | 'push';

// The branch of the folder a chat works in, with its state in a popover. With onStart, that also adds, commits, pulls and pushes, switches the folder to another
// branch, creates one, or starts a chat in a branch's worktree, which is made when there is none.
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
	const [creating, setCreating] = useState<Kind>();
	const [starting, setStarting] = useState<Kind>();
	const [error, setError] = useState('');
	const [acting, setActing] = useState<Action>();
	const [failure, setFailure] = useState('');
	const [message, setMessage] = useState('');
	const [acted, setActed] = useState(0);
	const shown = useRef(sessionId);
	const input = useRef<HTMLInputElement>(null);

	useEffect(() => {
		if (shown.current === sessionId) return;
		shown.current = sessionId;
		setRepository(undefined);
		setMessage('');
		setOpen(false);
	}, [sessionId]);

	useEffect(() => {
		if (busy && !open) return;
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
	}, [sessionId, busy, open, acted]);

	useEffect(() => {
		if (!open) return;
		let active = true;
		setPull(undefined);
		setQuery('');
		setCreating(undefined);
		setError('');
		setFailure('');
		void window.agent
			.getPullRequest(sessionId)
			.then((next) => active && setPull(next))
			.catch(() => undefined);
		return () => {
			active = false;
		};
	}, [sessionId, open]);

	if (!repository) return null;
	const { branch, commit, upstream, ahead, behind, unpushed, unpulled, changed, files, staged, unstaged, remote, worktrees } = repository;
	const label = branch ?? commit?.id ?? t('chat.git.detached');
	const name = query.trim();
	const matches = (value: string): boolean => value.toLowerCase().includes(name.toLowerCase());
	const trees = worktrees.filter((tree) => tree.branch && !tree.current && (matches(tree.branch) || matches(tree.folder)));
	const branches = repository.branches.filter((item) => matches(item.name) && !worktrees.some((tree) => tree.branch === item.name));
	const known = repository.branches.some((item) => item.name === name) || worktrees.some((tree) => tree.branch === name);

	const run = (action: Action, work: () => Promise<void>): void => {
		if (acting) return;
		setActing(action);
		setFailure('');
		void work()
			.catch((reason: unknown) => {
				if (shown.current === sessionId) setFailure(reason instanceof Error ? reason.message : t('chat.git.failed'));
			})
			.finally(() => {
				setActing(undefined);
				setActed((count) => count + 1);
			});
	};

	const create = (kind?: Kind): void => {
		setCreating(kind);
		setError('');
		input.current?.focus();
	};

	const start = (kind: Kind, target: string): void => {
		if (starting) return;
		setStarting(kind);
		setError('');
		const done = kind === 'branch' ? window.agent.switchBranch(sessionId, target) : window.agent.startWorktree(sessionId, target);
		void done
			.then((chat) => {
				setOpen(false);
				if (!chat) return;
				if (chat.botId) keepUnsent(chat.sessionId, { bot: chat.botId });
				if (chat.botId) window.dispatchEvent(new CustomEvent(APP_EVENTS.botChat, { detail: chat }));
				// The user went on to another chat meanwhile.
				if (shown.current === sessionId) onStart?.(chat.sessionId, chat.botId);
			})
			.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : t('chat.git.failed')))
			.finally(() => setStarting(undefined));
	};

	const placeholder = t(creating ? `chat.git.name.${creating}` : 'chat.git.find');
	const createGroup = (
		<CommandGroup>
			{(creating ? [creating] : (['branch', 'worktree'] as const)).map((kind) =>
				creating && (!name || known) ? null : (
					<CommandItem key={kind} value={`${creating ? 'create' : 'new'}:${kind}`} disabled={Boolean(starting)} onSelect={() => (name ? start(kind, name) : create(kind))}>
						{kind === 'branch' ? <GitBranchPlus aria-hidden="true" className="size-3.5" /> : <FolderPlus aria-hidden="true" className="size-3.5" />}
						<span className="min-w-0 truncate">{t(`chat.git.${name ? 'create' : 'new'}.${kind}`, { branch: name })}</span>
					</CommandItem>
				)
			)}
			{creating && (
				<CommandItem value="back" disabled={Boolean(starting)} onSelect={() => create()}>
					<ArrowLeft aria-hidden="true" className="size-3.5" />
					{t('chat.git.back')}
				</CommandItem>
			)}
		</CommandGroup>
	);

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<Tooltip disabled={open}>
				<TooltipTrigger
					render={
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
								{changed > 0 && <span className="shrink-0">● {changed}</span>}
								{ahead > 0 && <span className="shrink-0">↑ {ahead}</span>}
								{behind > 0 && <span className="shrink-0">↓ {behind}</span>}
							</Button>
						</PopoverTrigger>
					}
				/>
				<TooltipContent className="flex-col items-start gap-0.5 break-words">
					<span>{t('chat.git.open', { branch: label })}</span>
					<span>
						{[
							changed > 0 ? t('chat.git.changed', { count: changed }) : t('chat.git.clean'),
							...(ahead > 0 ? [t('chat.git.ahead', { count: ahead })] : []),
							...(behind > 0 ? [t('chat.git.behind', { count: behind })] : []),
						].join(' · ')}
					</span>
				</TooltipContent>
			</Tooltip>
			<PopoverContent align="start" side="top" onOpenAutoFocus={(event) => { if (input.current) { event.preventDefault(); input.current.focus(); } }} className="flex max-h-[min(40rem,var(--radix-popover-content-available-height))] w-80 flex-col p-0 text-xs">
				<div className="flex min-h-0 flex-col gap-1.5 overflow-y-auto p-3">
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
						<Lines
							label={t('chat.git.changed', { count: changed })}
							count={changed}
							lines={files.map((file) => ({ id: file.path, title: file.path }))}
							open={Boolean(onStart)}
							mark={onStart && ((id) => {
								const file = files.find((item) => item.path === id)!;
								return (
									<Checkbox
										className="size-3.5"
										aria-label={id}
										checked={file.staged === 'partly' ? 'indeterminate' : file.staged}
										onCheckedChange={() => run('add', () => window.agent.stageFiles(sessionId, file.staged !== true, [id, ...(file.from ? [file.from] : [])]))}
									/>
								);
							})}
						/>
					) : (
						<span className="text-muted-foreground">{t('chat.git.clean')}</span>
					)}
					{onStart && changed > 0 && (
						<form
							className="flex items-center gap-1.5"
							onSubmit={(event) => {
								event.preventDefault();
								if (!staged || !message.trim()) return;
								run('commit', () => window.agent.commitFiles(sessionId, message).then(() => setMessage('')));
							}}
						>
							{unstaged > 0 && (
								<Button type="button" variant="outline" size="xs" disabled={Boolean(acting)} onClick={() => run('add', () => window.agent.stageFiles(sessionId, true))}>
									{t('chat.git.addAll')}
								</Button>
							)}
							<Input value={message} onChange={(event) => setMessage(event.target.value)} placeholder={t('chat.git.message')} aria-label={t('chat.git.message')} className="h-6 min-w-0 flex-1 px-2 text-xs md:text-xs" />
							<Button type="submit" size="xs" disabled={Boolean(acting) || !staged || !message.trim()}>
								{acting === 'commit' && <Loader2 aria-hidden="true" className="animate-spin" />}
								{t('chat.git.commit')}
								{staged > 0 && ` ${staged}`}
							</Button>
						</form>
					)}
					{ahead > 0 && <Lines label={t('chat.git.ahead', { count: ahead })} count={ahead} lines={unpushed} open />}
					{behind > 0 && <Lines label={t('chat.git.behind', { count: behind })} count={behind} lines={unpulled} />}
					{onStart && remote && (
						<div className="flex gap-1.5">
							{upstream && (
								<Button type="button" variant="outline" size="xs" disabled={Boolean(acting)} onClick={() => run('pull', () => window.agent.pullBranch(sessionId))}>
									{acting === 'pull' ? <Loader2 aria-hidden="true" className="animate-spin" /> : <ArrowDown aria-hidden="true" />}
									{t('chat.git.pullNow')}
									{behind > 0 && ` ${behind}`}
								</Button>
							)}
							<Button type="button" variant={ahead > 0 ? 'default' : 'outline'} size="xs" disabled={Boolean(acting) || (!ahead && Boolean(upstream))} onClick={() => run('push', () => window.agent.pushBranch(sessionId))}>
								{acting === 'push' ? <Loader2 aria-hidden="true" className="animate-spin" /> : <ArrowUp aria-hidden="true" />}
								{t('chat.git.pushNow')}
								{ahead > 0 && ` ${ahead}`}
							</Button>
							<Button type="button" variant="ghost" size="icon-xs" aria-label={t('chat.git.fetchNow')} disabled={Boolean(acting)} onClick={() => run('fetch', () => window.agent.fetchBranch(sessionId))}>
								<RefreshCw aria-hidden="true" className={acting === 'fetch' ? 'animate-spin' : ''} />
							</Button>
						</div>
					)}
					{failure && <p role="alert" className="max-h-24 shrink-0 overflow-y-auto whitespace-pre-line break-words text-destructive">{failure}</p>}
				</div>
				{onStart && commit && (
					<Command shouldFilter={false} className="h-auto min-h-56 flex-1 rounded-none border-t bg-transparent">
						<CommandInput ref={input} value={query} onValueChange={setQuery} placeholder={placeholder} aria-label={placeholder} readOnly={Boolean(starting)} />
						<CommandList className="max-h-none min-h-0 flex-1">
							{(creating || !name) && createGroup}
							{!creating && trees.length > 0 && (
								<CommandGroup heading={t('chat.git.worktrees')}>
									{trees.map((tree) => (
										<CommandItem key={tree.folder} value={`tree:${tree.folder}`} disabled={Boolean(starting)} title={tree.folder} onSelect={() => start('worktree', tree.branch!)}>
											<GitBranch aria-hidden="true" className="size-3.5" />
											<span className="max-w-[60%] shrink-0 truncate">{tree.branch}</span>
											<span className="min-w-0 truncate text-muted-foreground">{tree.folder.split(/[\\/]/).pop()}</span>
										</CommandItem>
									))}
								</CommandGroup>
							)}
							{creating !== 'branch' && branches.length > 0 && (
								<CommandGroup heading={t(creating ? 'chat.git.existing' : 'chat.git.branches')}>
									{branches.slice(0, BRANCHES_MAX).map((item) => (
										<CommandItem key={item.name} value={`branch:${item.name}`} disabled={Boolean(starting)} onSelect={() => start(creating ?? 'branch', item.name)}>
											<GitBranch aria-hidden="true" className="size-3.5" />
											<span className="min-w-0 truncate">{item.name}</span>
											{item.remote && <span className="shrink-0 text-muted-foreground">{item.remote}</span>}
										</CommandItem>
									))}
									{branches.length > BRANCHES_MAX && <p className="px-2 py-1.5 text-muted-foreground">{t('chat.git.more', { count: branches.length - BRANCHES_MAX })}</p>}
								</CommandGroup>
							)}
							{!creating && name && !known && createGroup}
						</CommandList>
						<div className="shrink-0 border-t px-3 py-2 text-muted-foreground">
							{error ? (
								<p role="alert" className="max-h-32 overflow-y-auto whitespace-pre-line break-words text-destructive">{error}</p>
							) : starting ? (
								<p role="status" className="flex items-center gap-1.5"><Loader2 aria-hidden="true" className="size-3 animate-spin" />{t(`chat.git.starting.${starting}`)}</p>
							) : (
								<p>{t(creating && known && (creating === 'branch' || branches.length === 0) ? 'chat.git.exists' : `chat.git.hint.${creating ?? 'switch'}`)}</p>
							)}
						</div>
					</Command>
				)}
			</PopoverContent>
		</Popover>
	);
}
