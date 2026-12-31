import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Markdown } from '@/components/prompt-kit/markdown';
import { cn } from '@/lib/utils';
import { Entry } from '@/pages/home/components/Entry';
import { chatLinks, item, type ChatLink } from '@/pages/home/components/links';
import { markdownComponents } from '@/pages/home/components/markdown';
import { Source } from '@/pages/home/components/Source';
import { workspaceIndex } from '@/pages/home/components/workspace';
import { historyToChatMessages } from '@/pages/home/context';

type Found = { readonly reply: string; readonly links: readonly ChatLink[]; readonly loose: readonly string[] };

const SECTIONS = ['items', 'links'] as const;

export function ActivityOutcome({
	session,
	at,
	note,
	failed,
	files,
	folder,
	onOpen,
	children,
}: {
	readonly session?: string;
	readonly at?: string;
	readonly note?: string;
	readonly failed?: boolean;
	readonly files?: readonly string[];
	readonly folder?: string;
	readonly onOpen: (link: ChatLink) => void;
	readonly children?: ReactNode;
}): React.JSX.Element {
	const { t } = useTranslation();
	const [found, setFound] = useState<Found>();
	const listed = files?.join('\n');
	const reads = Boolean(session ?? listed);
	useEffect(() => {
		if (!reads) return;
		let active = true;
		void Promise.all([
			session ? window.agent.getLastMessages(session) : [],
			workspaceIndex(),
			session ? window.agent.getFolder(session) : folder,
		])
			.then(([history, index, own]) => {
				if (!active) return;
				const workspace = { ...index, folder: own };
				const all = historyToChatMessages(history);
				const end = at ? Date.parse(at) : Infinity;
				const start = all.findLastIndex((message) => message.role === 'user' && (message.createdAtMs ?? 0) <= end);
				const next = all.findIndex((message, index) => index > start && message.role === 'user');
				const turn = all.slice(start + 1, next < 0 ? undefined : next);
				const paths = listed ? listed.split('\n') : [];
				setFound({
					reply: turn.findLast((message) => message.role === 'agent' && message.content.trim())?.content ?? '',
					links: [
						...paths.flatMap((path) => item(path, workspace) ?? []),
						...chatLinks(turn, workspace).filter((link) => link.kind === 'file' || link.kind === 'folder' || (link.kind === 'web' && !link.route)),
					],
					loose: paths.filter((path) => !item(path, workspace)),
				});
			})
			.catch(() => {
				if (active) setFound({ reply: '', links: [], loose: [] });
			});
		return () => {
			active = false;
		};
	}, [reads, session, at, folder, listed]);
	return (
		<div className="mt-1.5 flex min-w-0 flex-col gap-2">
			{note && <p className={cn('text-xs whitespace-pre-wrap break-words', failed ? 'text-destructive' : 'text-foreground')}>{note}</p>}
			{reads && !found && <p className="text-xs text-muted-foreground">{t('chat.coding.loading')}</p>}
			{found?.reply && (
				<div className="max-h-64 overflow-y-auto rounded-md border px-2.5 py-2">
					<Markdown className="min-w-0 max-w-full break-words text-xs [overflow-wrap:anywhere]" components={markdownComponents}>
						{found.reply}
					</Markdown>
				</div>
			)}
			{found &&
				SECTIONS.map((id) => {
					const shown = found.links.filter((link) => (link.kind === 'web') === (id === 'links'));
					if (shown.length === 0) return null;
					return (
						<section key={id} className="flex min-w-0 flex-col">
							<h3 className="text-xs font-medium text-muted-foreground">
								{t(`chat.panel.${id}`)} <span className="font-normal tabular-nums">{shown.length}</span>
							</h3>
							<ul className="-mx-2 flex max-h-60 min-w-0 flex-col gap-0.5 overflow-y-auto">
								{shown.map((link) => (
									<li key={link.key}>
										{link.kind === 'web' ? (
											<Source link={link} load={false} onOpen={() => onOpen(link)} />
										) : link.kind === 'asset' ? null : (
											<Entry link={link} onOpen={() => onOpen(link)} />
										)}
									</li>
								))}
							</ul>
						</section>
					);
				})}
			{found && found.loose.length > 0 && (
				<ul className="max-h-24 overflow-y-auto font-mono text-xs">
					{found.loose.map((file) => (
						<li key={file} className="truncate" title={file}>
							{file}
						</li>
					))}
				</ul>
			)}
			{found && !note && !found.reply && found.links.length + found.loose.length === 0 && (
				<p className="text-xs text-muted-foreground">{t('settings.cron.inbox.noReport')}</p>
			)}
			{children}
		</div>
	);
}
