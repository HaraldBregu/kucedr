import { useRef, useState, type CSSProperties, type ReactElement } from 'react';
import { Search, X } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { NavigationBarContainer } from '@/components/app/navigationbar/NavigationBarContainer';
import { Button } from '@/components/ui/button';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group';
import { ResizableHandle, ResizablePanel } from '@/components/ui/resizable';
import type { ChatLink } from '@/pages/home/components/links';
import { Asset } from '@/pages/home/components/Asset';
import { Entry } from '@/pages/home/components/Entry';
import { linkMatches } from '@/pages/home/components/match';
import { Source } from '@/pages/home/components/Source';

// The details of an open task session, in a resizable container of its own that looks as the session's does: the workspace items
// and links it names in one list, in the order the session names them, narrowed by a search, each opened with a click.
export function TaskLinks({
	links,
	onOpen,
	onClose,
}: {
	readonly links: readonly ChatLink[];
	readonly onOpen: (link: ChatLink) => void;
	readonly onClose: () => void;
}): ReactElement {
	const { t } = useTranslation();
	const [previews, setPreviews] = useState(false);
	const [query, setQuery] = useState('');
	const input = useRef<HTMLInputElement>(null);
	const search = query.trim().toLowerCase();
	const shown = search ? links.filter((link) => linkMatches(link, search)) : links;
	const previewable = shown.some((link) => link.kind === 'web' && !link.tool && link.route !== 'tor' && link.route !== 'proxy' && link.route !== 'vpn');
	return (
		<>
			<ResizableHandle aria-label={t('chat.panel.detailsResize', 'Resize details')} />
			<ResizablePanel id="home-task-links" defaultSize={384} minSize={240} maxSize={640} groupResizeBehavior="preserve-pixel-size" className="min-w-0">
				<aside id="task-links" aria-label={t('chat.panel.details', 'Details')} className="relative flex h-full flex-col bg-background text-foreground">
					<NavigationBarContainer className="gap-1 px-2.5">
						<span className="min-w-0 flex-1 truncate px-1.5 text-sm font-medium">{t('chat.panel.details', 'Details')}</span>
						<Button
							type="button"
							variant="ghost"
							size="icon"
							aria-label={t('common.close', 'Close')}
							title={t('common.close', 'Close')}
							className="size-8 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
							style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
							onClick={onClose}
						>
							<X className="size-4" />
						</Button>
					</NavigationBarContainer>
					<div className="shrink-0 px-3.5 pb-2">
						<InputGroup>
							<InputGroupInput
								ref={input}
								type="search"
								value={query}
								placeholder={t('chat.panel.search', 'Search details')}
								aria-label={t('chat.panel.search', 'Search details')}
								className="h-full [&::-webkit-search-cancel-button]:hidden"
								onChange={(event) => setQuery(event.target.value)}
								onKeyDown={(event) => event.key === 'Escape' && setQuery('')}
							/>
							<InputGroupAddon>
								<Search aria-hidden="true" />
							</InputGroupAddon>
							{query && (
								<InputGroupAddon align="inline-end">
									<InputGroupButton
										size="icon-xs"
										aria-label={t('common.clear', 'Clear')}
										onClick={() => {
											setQuery('');
											input.current?.focus();
										}}
									>
										<X />
									</InputGroupButton>
								</InputGroupAddon>
							)}
						</InputGroup>
					</div>
					<div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3.5 pb-4 [&>*]:shrink-0">
						{previewable && !previews && (
							<Button type="button" variant="outline" size="sm" className="w-full" onClick={() => setPreviews(true)}>
								{t('chat.sources.loadPreviews')}
							</Button>
						)}
						{shown.length > 0 ? (
							<ul className="flex min-w-0 flex-col gap-0.5">
								{shown.map((link) => (
									<li key={link.key}>
										{link.kind === 'web' ? (
											<Source link={link} load={previews} onOpen={() => onOpen(link)} />
										) : link.kind === 'asset' ? (
											<Asset link={link} onOpen={() => onOpen(link)} />
										) : (
											<Entry link={link} onOpen={() => onOpen(link)} />
										)}
									</li>
								))}
							</ul>
						) : (
							<p className="px-3 py-6 text-center text-sm text-muted-foreground">{t('chat.panel.noMatches', 'Nothing matches.')}</p>
						)}
					</div>
				</aside>
			</ResizablePanel>
		</>
	);
}
