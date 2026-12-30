import { useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { Bot } from '@shared/bot';
import { BotCard } from './Card';

// The bots a reply shows, as they are now: one large card, or a grid of small ones. A bot deleted since is left out.
export function BotCards({ all, names }: { readonly all: boolean; readonly names: readonly string[] }): ReactElement | null {
	const { t } = useTranslation();
	const [bots, setBots] = useState<readonly Bot[]>([]);
	useEffect(() => {
		const load = (): void => void window.bots.list().then(setBots).catch(() => undefined);
		load();
		return window.agent.onSessionsChanged(load);
	}, []);
	const shown = all ? bots : names.flatMap((name) => bots.find((bot) => bot.name.toLowerCase() === name) ?? []);
	if (!shown.length) return null;
	const full = !all && shown.length === 1;
	return (
		<ul aria-label={t('bots.title', 'Bots')} className={full ? 'my-2 w-full max-w-md' : 'my-2 grid w-full auto-rows-fr grid-cols-[repeat(auto-fill,minmax(min(15rem,100%),1fr))] gap-2'}>
			{shown.map((bot) => (
				<li key={bot.id} className="min-w-0">
					<BotCard bot={bot} bots={bots} full={full} />
				</li>
			))}
		</ul>
	);
}
