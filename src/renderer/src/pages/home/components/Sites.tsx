import { useMemo, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Near } from '@/components/near';
import { Button } from '@/components/ui/button';
import { useSpaces } from '@/spaces/context';
import { homePage } from './home';
import { same, webLinks } from './links';
import { Site } from './Site';

// ponytail: the first 12 websites of a reply; its text still links the rest.
const MOST = 12;

// The websites a reply names, as a row of cards that scrolls sideways, loaded near the view: a page a search found from its own
// address, any other with the picture of its site's home page. In a sealed case no site is contacted before a click.
export function Sites({ content, searched }: { readonly content: string; readonly searched: string }): ReactElement | null {
	const { t } = useTranslation();
	const { current, workspaces } = useSpaces();
	const sealed = workspaces.find((workspace) => workspace.id === current)?.sealed === true;
	const [near, setNear] = useState(false);
	const [asked, setAsked] = useState(false);
	const links = useMemo(() => webLinks(content).slice(0, MOST), [content]);
	const found = useMemo(() => new Map(searched ? searched.split('\n').map((url) => [same(url), url]) : []), [searched]);
	if (!links.length) return null;
	const load = near && (!sealed || asked);
	return (
		<div className="my-2 w-full min-w-0">
			{!near && <Near onNear={() => setNear(true)} />}
			<ul aria-label={t('chat.panel.links')} className="flex w-full min-w-0 scroll-fade-x snap-x scroll-px-1 scrollbar-none gap-3 overflow-x-auto overscroll-x-contain p-1">
				{links.map((link) => {
					const page = found.get(link.key) ?? (asked ? link.url : undefined);
					const home = homePage(link.url);
					return (
						<li key={link.key} className="w-64 max-w-[85%] shrink-0 snap-start">
							<Site link={link} preview={load ? (page ?? home) : undefined} pictureOnly={!page && (!home || same(home) !== link.key)} />
						</li>
					);
				})}
			</ul>
			{sealed && !asked && (
				<Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => setAsked(true)}>
					{t('chat.sources.loadPreviews')}
				</Button>
			)}
		</div>
	);
}
