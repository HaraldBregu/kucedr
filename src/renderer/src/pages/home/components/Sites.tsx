import { useMemo, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Near } from '@/components/near';
import { Button } from '@/components/ui/button';
import { useSpaces } from '@/spaces/context';
import { cn } from '@/lib/utils';
import { same, webLinks } from './links';
import { Site } from './Site';

// ponytail: the first 12 websites of a reply; its text still links the rest.
const MOST = 12;

// The websites a reply names, as cards. Those a search found load their preview near the view, the others after a click; in a sealed
// case no site is contacted unasked.
export function Sites({ content, searched }: { readonly content: string; readonly searched: string }): ReactElement | null {
	const { t } = useTranslation();
	const { current, workspaces } = useSpaces();
	const sealed = workspaces.find((workspace) => workspace.id === current)?.sealed === true;
	const [near, setNear] = useState(false);
	const [asked, setAsked] = useState(false);
	const links = useMemo(() => webLinks(content).slice(0, MOST), [content]);
	const found = useMemo(() => new Map(sealed || !searched ? [] : searched.split('\n').map((url) => [same(url), url])), [sealed, searched]);
	if (!links.length) return null;
	return (
		<div className="my-2 w-full">
			{!near && <Near onNear={() => setNear(true)} />}
			<ul aria-label={t('chat.panel.links')} className={cn('grid w-full gap-2', links.length === 1 ? 'max-w-sm' : 'auto-rows-fr grid-cols-[repeat(auto-fill,minmax(min(14rem,100%),1fr))]')}>
				{links.map((link) => (
					<li key={link.key} className="min-w-0">
						<Site link={link} preview={near ? (found.get(link.key) ?? (asked ? link.url : undefined)) : undefined} />
					</li>
				))}
			</ul>
			{!asked && links.some((link) => !found.has(link.key)) && (
				<Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => setAsked(true)}>
					{t('chat.sources.loadPreviews')}
				</Button>
			)}
		</div>
	);
}
