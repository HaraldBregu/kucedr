import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { Bot, BotTrigger } from '@shared/bot';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BotRow } from '../Row';

// A background task that starts when another bot ends one of its own: which bot, and how its task ended.
export function EventTrigger({
	trigger,
	bots,
	onChange,
}: {
	readonly trigger: Extract<BotTrigger, { kind: 'event' }>;
	readonly bots: readonly Bot[];
	readonly onChange: (trigger: BotTrigger) => void;
}): ReactElement {
	const { t } = useTranslation();
	const anyBot = t('bots.event.anyBot', 'Any bot');
	const outcomes = {
		any: t('bots.event.any', 'Finishes or fails'),
		done: t('bots.event.done', 'Finishes'),
		failed: t('bots.event.failed', 'Fails'),
	};
	const set = (bot: string | undefined, outcome: 'done' | 'failed' | undefined): void => onChange({ kind: 'event', ...(bot ? { bot } : {}), ...(outcome ? { outcome } : {}) });
	return (
		<>
			<BotRow title={t('bots.event.bot', 'Bot')}>
				<Select value={trigger.bot ?? 'any'} onValueChange={(value) => value && set(value === 'any' ? undefined : value, trigger.outcome)}>
					<SelectTrigger className="w-auto" aria-label={t('bots.event.bot', 'Bot')}>
						<SelectValue>{bots.find((bot) => bot.id === trigger.bot)?.name ?? anyBot}</SelectValue>
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="any">{anyBot}</SelectItem>
						{bots.map((bot) => (
							<SelectItem key={bot.id} value={bot.id}>
								{bot.name}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</BotRow>
			<BotRow
				title={t('bots.event.outcome', 'When its task')}
				hint={t('bots.triggerEventHint', 'The task starts each time that bot ends a piece of work: a reply in a chat with you, a task handed to it or one of its own background tasks. It gets the last reply. A bot is never started by work it led to itself.')}
			>
				<Select value={trigger.outcome ?? 'any'} onValueChange={(value) => value && set(trigger.bot, value === 'any' ? undefined : (value as 'done' | 'failed'))}>
					<SelectTrigger className="w-auto" aria-label={t('bots.event.outcome', 'When its task')}>
						<SelectValue>{outcomes[trigger.outcome ?? 'any']}</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{(Object.keys(outcomes) as (keyof typeof outcomes)[]).map((value) => (
							<SelectItem key={value} value={value}>
								{outcomes[value]}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</BotRow>
		</>
	);
}
