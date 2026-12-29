import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { BotSection } from '../bots/Section';
import { Asset } from '../components/Asset';
import { Entry } from '../components/Entry';
import type { ChatLink } from '../components/links';
import { Source } from '../components/Source';

const SECTIONS: readonly { readonly id: string; readonly kinds: readonly ChatLink['kind'][] }[] = [
	{ id: 'items', kinds: ['file', 'folder'] },
	{ id: 'library', kinds: ['asset'] },
	{ id: 'links', kinds: ['web'] },
];

// What a chat names, as the chat sidebar shows it: workspace items, library and web links, each a titled list opened with a click.
export function ChatLinks({
	links,
	previews,
	busy,
	onPreviews,
	onOpen,
}: {
	readonly links: readonly ChatLink[];
	readonly previews: boolean;
	readonly busy: boolean;
	readonly onPreviews: () => void;
	readonly onOpen: (link: ChatLink) => void;
}): ReactElement {
	const { t } = useTranslation();
	const previewable = links.some((link) => link.kind === 'web' && !link.tool && link.route !== 'tor' && link.route !== 'proxy' && link.route !== 'vpn');
	return (
		<>
			{SECTIONS.map(({ id, kinds }) => {
				const shown = links.filter((link) => kinds.includes(link.kind));
				if (shown.length === 0) return null;
				return (
					<BotSection key={id} id={`chat-${id}`} bare count={shown.length} title={t(`chat.panel.${id}`)}>
						{id === 'links' && previewable && !previews ? (
							<div className="px-3 pb-1">
								<Button type="button" variant="outline" size="sm" className="w-full" onClick={onPreviews}>
									{t('chat.sources.loadPreviews')}
								</Button>
							</div>
						) : null}
						<ul className="flex min-w-0 flex-col gap-0.5 px-1">
							{shown.map((link) => (
								<li key={link.key}>
									{link.kind === 'web' ? (
										<Source link={link} load={previews && !busy} onOpen={() => onOpen(link)} />
									) : link.kind === 'asset' ? (
										<Asset link={link} onOpen={() => onOpen(link)} />
									) : (
										<Entry link={link} onOpen={() => onOpen(link)} />
									)}
								</li>
							))}
						</ul>
					</BotSection>
				);
			})}
		</>
	);
}
