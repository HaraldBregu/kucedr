import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2 } from '@kucedr/icons';
import type { Bot } from '@shared/bot';
import type { MemoryEntry } from '@shared/memory_types';
import { Button } from '@/components/ui/button';
import { SettingsPanel, SettingsRow, SettingsSection } from '../../components';

export function Bots(): React.JSX.Element {
	const { t } = useTranslation();
	const [bots, setBots] = useState<{ bot: Bot; entries: MemoryEntry[] }[]>([]);
	const [error, setError] = useState<string | null>(null);
	const fail = (failure: unknown): void =>
		setError(failure instanceof Error ? failure.message : String(failure));
	const reload = (): void => {
		void window.bots
			.list()
			.then((list) =>
				Promise.all(
					list.map(async (bot) => ({ bot, entries: await window.bots.memories(bot.id) }))
				)
			)
			.then((all) => setBots(all.filter((item) => item.entries.length > 0)))
			.catch(fail);
	};
	useEffect(reload, []);
	return (
		<>
			{error && (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			)}
			{bots.map(({ bot, entries }) => (
				<SettingsSection
					key={bot.id}
					title={t('settings.memory.botRemembered', { name: bot.name })}
					description={t('settings.memory.botRememberedDescription')}
				>
					<SettingsPanel>
						{entries.map((entry) => (
							<SettingsRow
								key={entry.id}
								title={entry.fact}
								description={[
									entry.section,
									entry.retiredAt &&
										(entry.reason === 'expired'
											? t('settings.memory.expired')
											: t('settings.memory.replaced')),
									entry.createdAt && new Date(entry.createdAt).toLocaleDateString(),
								]
									.filter(Boolean)
									.join(' · ')}
								actions={
									<Button
										type="button"
										variant="ghost"
										size="icon-sm"
										aria-label={t('common.delete')}
										title={t('common.delete')}
										onClick={() => {
											setError(null);
											void window.bots.forget(bot.id, entry.id).then(reload).catch(fail);
										}}
									>
										<Trash2 />
									</Button>
								}
							/>
						))}
					</SettingsPanel>
				</SettingsSection>
			))}
		</>
	);
}
