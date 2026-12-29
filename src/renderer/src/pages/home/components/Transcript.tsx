import { useEffect, useState } from 'react';
import { ChevronDown } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { CodingActivitySession, CodingSessionBlock } from '@shared/coding_types';
import { Markdown } from '@/components/prompt-kit/markdown';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';
import { markdownComponents } from './markdown';

// Every message, command and tool call of one coding session; messages and commands open from a one-line preview.
// ponytail: reloads when the session's status or last event changes, not on each streamed word.
export function Transcript({ session }: { readonly session: CodingActivitySession }): React.JSX.Element {
	const { t } = useTranslation();
	const [blocks, setBlocks] = useState<readonly CodingSessionBlock[] | null>(null);
	useEffect(() => {
		let active = true;
		void window.coder
			.activityLog(session.id)
			.then((snapshot) => {
				if (active) setBlocks(snapshot.blocks);
			})
			.catch(() => {
				if (active) setBlocks([]);
			});
		return () => {
			active = false;
		};
	}, [session.id, session.status, session.lastEvent]);
	if (!blocks?.length)
		return (
			<p className="px-4 pb-3 text-xs text-muted-foreground">{t(blocks ? 'chat.coding.empty' : 'chat.coding.loading')}</p>
		);
	return (
		<ol className="flex flex-col gap-1.5 px-4 pb-4 text-sm">
			{blocks.map((block) => (
				<li key={block.id} className="min-w-0">
					{block.type === 'message' || block.type === 'command' ? (
						<Collapsible className="overflow-hidden rounded-[10px] border border-border">
							<CollapsibleTrigger className="group flex w-full min-w-0 items-center gap-2 bg-muted/40 px-2.5 py-1.5 text-left text-xs">
								<span className={cn('shrink-0 font-medium', block.type === 'command' && block.status === 'failed' && 'text-destructive')}>
									{block.type === 'command' ? '$' : block.role === 'user' ? t('chat.coding.instruction') : session.harness}
								</span>
								<span className={cn('min-w-0 truncate text-muted-foreground', block.type === 'command' && 'font-mono')}>
									{block.type === 'command' ? block.command : block.content}
								</span>
								<ChevronDown className="ml-auto size-3.5 shrink-0 text-muted-foreground transition-transform group-data-open:rotate-180" aria-hidden />
							</CollapsibleTrigger>
							<CollapsibleContent>
								{block.type === 'message' ? (
									<Markdown className="min-w-0 max-w-full break-words px-2.5 py-2 [overflow-wrap:anywhere]" components={markdownComponents}>
										{block.content}
									</Markdown>
								) : (
									<pre className="max-h-60 overflow-auto whitespace-pre-wrap px-2.5 py-2 font-mono text-xs text-muted-foreground">
										{`$ ${block.command}${block.output ? `\n${block.output}` : ''}`}
									</pre>
								)}
							</CollapsibleContent>
						</Collapsible>
					) : (
						<p className="truncate text-xs text-muted-foreground">
							{block.toolName} · {t(`chat.coding.${block.status}`)}
						</p>
					)}
				</li>
			))}
		</ol>
	);
}
