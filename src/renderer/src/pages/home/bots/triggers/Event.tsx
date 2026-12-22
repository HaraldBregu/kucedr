import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { BOT_COMMAND_MAX, type Bot, type BotTrigger } from '@shared/bot';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BotRow } from '../Row';

type EventStart = Extract<BotTrigger, { kind: 'event' }>;

// A background task that starts when another bot ends a piece of work, or a command in its terminal: which bot, how its work ended
// or which commands.
export function EventTrigger({
	trigger,
	bots,
	onChange,
}: {
	readonly trigger: EventStart;
	readonly bots: readonly Bot[];
	readonly onChange: (trigger: BotTrigger) => void;
}): ReactElement {
	const { t } = useTranslation();
	const anyBot = t('bots.event.anyBot', 'Any bot');
	const outcomes = {
		any: t('bots.event.any', 'Finishes or fails'),
		done: t('bots.event.done', 'Finishes'),
		failed: t('bots.event.failed', 'Fails'),
		command: t('bots.event.command', 'Ends a command'),
	};
	// Only a bot in a terminal tells of its commands.
	const terminal = (id?: string): boolean => bots.some((bot) => (!id || bot.id === id) && bot.harness?.terminal);
	const commands = trigger.outcome === 'command';
	const set = (bot: string | undefined, outcome: EventStart['outcome'], command = trigger.command): void =>
		onChange({ kind: 'event', ...(bot ? { bot } : {}), ...(outcome ? { outcome } : {}), ...(outcome === 'command' && command ? { command } : {}) });
	const pick = (bot: string | undefined): void => set(bot, commands && !terminal(bot) ? undefined : trigger.outcome);
	return (
		<>
			<BotRow title={t('bots.event.bot', 'Bot')}>
				<Select value={trigger.bot ?? 'any'} onValueChange={(value) => value && pick(value === 'any' ? undefined : value)}>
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
				title={t('bots.event.outcome', 'When it')}
				hint={commands ? t('bots.triggerCommandHint', 'The task starts each time a command ends that this bot ran in its terminal. It gets the command, its exit code and the end of its output.') : t('bots.triggerEventHint', 'The task starts each time that bot ends a piece of work: a reply in a chat with you, a task handed to it or one of its own background tasks. It gets the last reply. A bot is never started by work it led to itself.')}
			>
				<Select value={trigger.outcome ?? 'any'} onValueChange={(value) => value && set(trigger.bot, value === 'any' ? undefined : (value as EventStart['outcome']))}>
					<SelectTrigger className="w-auto" aria-label={t('bots.event.outcome', 'When it')}>
						<SelectValue>{outcomes[trigger.outcome ?? 'any']}</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{(Object.keys(outcomes) as (keyof typeof outcomes)[])
							.filter((value) => value !== 'command' || commands || terminal(trigger.bot))
							.map((value) => (
								<SelectItem key={value} value={value}>
									{outcomes[value]}
								</SelectItem>
							))}
					</SelectContent>
				</Select>
			</BotRow>
			{commands && (
				<BotRow title={t('bots.event.filter', 'Only commands with')} hint={t('bots.event.filterHint', 'Leave it empty for every command; a coding agent runs many.')} below>
					<Input
						value={trigger.command ?? ''}
						maxLength={BOT_COMMAND_MAX}
						onChange={(event) => set(trigger.bot, 'command', event.target.value)}
						placeholder="npm test"
						aria-label={t('bots.event.filter', 'Only commands with')}
						className="font-mono focus-visible:outline-none!"
					/>
				</BotRow>
			)}
		</>
	);
}
