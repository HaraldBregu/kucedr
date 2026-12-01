import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import type { CaseCapture } from '@shared/case';
import { Badge } from '@/components/ui/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { useSpaces } from '@/spaces/context';
import { claimsOf } from './claim';

// Under an answer in a sealed case: each claim with the captures behind it, or "Unverified".
export function Claims({ content }: { readonly content: string }): React.JSX.Element | null {
	const { t } = useTranslation();
	const { current, workspaces } = useSpaces();
	const sealed = workspaces.find((workspace) => workspace.id === current)?.sealed === true;
	const [captures, setCaptures] = useState<ReadonlyMap<string, CaseCapture>>(new Map());
	useEffect(() => {
		if (!sealed) return;
		void window.workspaces
			.caseInfo(current)
			.then((info) => setCaptures(new Map(info.captures.map((capture) => [capture.id, capture]))), () => undefined);
	}, [sealed, current, content]);
	if (!sealed) return null;
	const claims = claimsOf(content);
	if (!claims.length) return null;
	const unverified = claims.filter((claim) => !claim.captures.some((id) => captures.has(id))).length;
	return (
		<Collapsible className="mt-2 rounded-lg border border-border/70 text-sm">
			<CollapsibleTrigger className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-muted-foreground">
				<span>{t('chat.claims.summary', { count: claims.length, unverified })}</span>
				<ChevronDown className="size-4" />
			</CollapsibleTrigger>
			<CollapsibleContent>
				<ul className="divide-y divide-border/60 border-t border-border/60">
					{claims.map((claim, index) => {
						const found = claim.captures.flatMap((id) => {
							const capture = captures.get(id);
							return capture ? [capture] : [];
						});
						return (
							<li key={index} className="flex flex-col gap-1 px-3 py-2">
								<span className="text-foreground/90">{claim.text}</span>
								<span className="flex flex-wrap gap-1">
									{found.length ? (
										found.map((capture) => (
											<Badge
												key={capture.id}
												variant="secondary"
												className="cursor-pointer"
												title={`${capture.url}\n${capture.time} · SHA-256 ${capture.sha256}`}
												onClick={() => void window.workspaces.caseOpen(current, capture.file).catch(() => undefined)}
											>
												{capture.title || capture.url}
											</Badge>
										))
									) : (
										<Badge variant="destructive">{t('chat.claims.unverified')}</Badge>
									)}
								</span>
							</li>
						);
					})}
				</ul>
			</CollapsibleContent>
		</Collapsible>
	);
}
