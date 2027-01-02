import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { BOT_URL_MAX, type BotTrigger } from '@shared/bot';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BotRow } from '../Row';

const EVERY = [5, 15, 30, 60, 360, 1440];

export function PageTrigger({ trigger, onChange }: { readonly trigger: Extract<BotTrigger, { kind: 'page' }>; readonly onChange: (trigger: BotTrigger) => void }): ReactElement {
	const { t } = useTranslation();
	const label = (minutes: number): string =>
		minutes % 60
			? t('bots.page.minutes', { count: minutes, defaultValue_one: '{{count}} minute', defaultValue_other: '{{count}} minutes' })
			: t('bots.page.hours', { count: minutes / 60, defaultValue_one: '{{count}} hour', defaultValue_other: '{{count}} hours' });
	return (
		<>
			<BotRow
				title={t('bots.page.address', 'Address')}
				hint={t(
					'bots.triggerPageHint',
					'A page, feed or JSON address that anyone can read. The first check only keeps a copy; after that the task starts when the text changed, and gets the lines that were added and removed. It is checked only while the app is open. Pages built by JavaScript or behind a sign-in are not seen. In a workspace that connects through Tor, a proxy or a VPN it is not checked.'
				)}
				below
			>
				<Input
					type="url"
					value={trigger.url}
					maxLength={BOT_URL_MAX}
					onChange={(event) => onChange({ ...trigger, url: event.target.value })}
					placeholder="https://example.com/news"
					aria-label={t('bots.page.address', 'Address')}
					className="focus-visible:outline-none!"
				/>
			</BotRow>
			<BotRow title={t('bots.page.every', 'Check every')}>
				<Select value={String(trigger.minutes)} onValueChange={(value) => value && onChange({ ...trigger, minutes: Number(value) })}>
					<SelectTrigger className="w-auto" aria-label={t('bots.page.every', 'Check every')}>
						<SelectValue>{label(trigger.minutes)}</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{EVERY.map((minutes) => (
							<SelectItem key={minutes} value={String(minutes)}>
								{label(minutes)}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</BotRow>
		</>
	);
}
