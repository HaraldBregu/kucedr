import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { CodingActivitySession } from '@shared/coding_types';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Transcript } from './components/Transcript';

// The coding-agent sessions linked to this chat, newest first, each with its full transcript.
export function ChatCoding({ sessions }: { readonly sessions: readonly CodingActivitySession[] }): React.JSX.Element {
	const { t } = useTranslation();
	return (
		<Card id="chat-information" aria-label={t('chat.coding.title')} className="no-scrollbar max-h-full min-h-0 gap-0 overflow-y-auto border border-border py-0 shadow-sm ring-0">
			{sessions.map((session, index) => (
				<Collapsible key={session.id} defaultOpen={index === 0} className="flex shrink-0 flex-col">
					<CollapsibleTrigger render={<Button variant="ghost" className="group h-auto w-full shrink-0 items-start justify-between gap-2 rounded-none px-4 py-3 text-left text-sm font-normal hover:bg-transparent aria-expanded:bg-transparent" />}>
						<span className="flex min-w-0 flex-col gap-0.5">
							<span className="line-clamp-2 whitespace-normal break-words">{session.task}</span>
							<span className="text-xs text-muted-foreground">
								{[session.harness, t(`activity.status.${session.status}`)].filter(Boolean).join(' · ')}
							</span>
						</span>
						<ChevronDown className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-data-open:rotate-180" aria-hidden />
					</CollapsibleTrigger>
					<CollapsibleContent>
						<Transcript session={session} />
					</CollapsibleContent>
				</Collapsible>
			))}
		</Card>
	);
}
