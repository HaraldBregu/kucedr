import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CodingActivitySession, CodingSessionBlock } from '@shared/coding_types';
import { Markdown } from '@/components/prompt-kit/markdown';
import { cn } from '@/lib/utils';
import { markdownComponents } from './markdown';

// Every message, command and tool call of one coding session.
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
		<ol className="flex flex-col gap-3 px-4 pb-4 text-sm">
			{blocks.map((block) => (
				<li key={block.id} className="min-w-0">
					{block.type === 'message' ? (
						<>
							<p className="mb-0.5 text-xs text-muted-foreground">
								{block.role === 'user' ? t('chat.coding.instruction') : session.harness}
							</p>
							<Markdown className="min-w-0 max-w-full break-words [overflow-wrap:anywhere]" components={markdownComponents}>
								{block.content}
							</Markdown>
						</>
					) : block.type === 'command' ? (
						<div className="overflow-hidden rounded-[10px] border border-border">
							<p
								className={cn('truncate bg-muted/40 px-2.5 py-1.5 font-mono text-xs', block.status === 'failed' && 'text-destructive')}
								title={block.command}
							>
								$ {block.command}
							</p>
							{block.output ? (
								<pre className="max-h-40 overflow-auto whitespace-pre-wrap px-2.5 py-1.5 font-mono text-xs text-muted-foreground">
									{block.output}
								</pre>
							) : null}
						</div>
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
