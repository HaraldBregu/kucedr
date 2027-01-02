import { useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { Globe } from '@kucedr/icons';
import type { BrowserRoute } from '../../../../../shared/browser';
import type { BrowserPlace } from '../../../../../shared/browser_import';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { frequent } from './frequent';
import { ROUTE_LOOKS } from './routes';

const PLACES = 8;

export function BrowserStart({
	route,
	onOpen,
}: {
	readonly route: BrowserRoute;
	readonly onOpen: (url: string) => void;
}): ReactElement {
	const { t } = useTranslation();
	const location = useLocation();
	const [groups, setGroups] = useState<{ label: string; places: BrowserPlace[] }[]>([]);
	useEffect(() => {
		if (route !== 'direct') return;
		void Promise.all([window.browserPane.history(), window.browserPane.bookmarks()])
			.then(([visits, bookmarks]) =>
				setGroups(
					[
						{ label: 'browserPane.start.frequent', places: frequent(visits, PLACES) },
						{ label: 'settings.browser.bookmarks', places: bookmarks.slice(0, PLACES) },
					].filter((group) => group.places.length > 0)
				)
			)
			.catch(() => undefined);
	}, [route, location]);
	const look = route === 'direct' ? undefined : ROUTE_LOOKS[route];
	const Icon = look?.icon ?? Globe;
	if (groups.length === 0)
		return (
			<Empty>
				<EmptyHeader>
					<EmptyMedia variant="icon">
						<Icon />
					</EmptyMedia>
					<EmptyTitle>{look ? t('browserPane.routeTab', { route: t(look.label) }) : t('settings.shortcuts.keys.browserNewTab')}</EmptyTitle>
					<EmptyDescription>{t(look?.hint ?? 'browserPane.start.description')}</EmptyDescription>
				</EmptyHeader>
			</Empty>
		);
	return (
		<div className="flex w-full max-w-xl flex-col gap-6 self-start">
			{groups.map(({ label, places }) => (
				<section key={label} aria-label={t(label)} className="flex flex-col gap-2">
					<h2 className="text-sm font-medium">{t(label)}</h2>
					<div className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-2">
						{places.map((place) => {
							const host = URL.canParse(place.url) ? new URL(place.url).hostname.replace(/^www\./, '') : place.url;
							return (
								<Button
									key={place.url}
									type="button"
									variant="outline"
									title={place.url}
									className="h-auto min-w-0 flex-col items-start gap-0 px-3 py-2"
									onClick={() => onOpen(place.url)}
								>
									<span className="w-full truncate text-left text-xs">{place.title.trim() || host}</span>
									<span className="w-full truncate text-left text-xs font-normal text-muted-foreground">{host}</span>
								</Button>
							);
						})}
					</div>
				</section>
			))}
		</div>
	);
}
