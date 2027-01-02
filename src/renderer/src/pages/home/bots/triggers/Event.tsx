import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { BOT_COMMAND_MAX, type Bot, type BotTrigger } from '@shared/bot';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BotRow } from '../Row';

type EventStart = Extract<BotTrigger, { kind: 'event' }>;

// A background task that starts when another bot ends a piece of work, or a command in its terminal: which bot, how its work ended
// or which commands. Picking one of its background tasks turns the trigger into one that waits for that task.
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
	const commands = trigger.outcome === 'command';
	const anyWork = t('bots.event.anyWork', 'Any work');
	const tasked = bots.filter((bot) => bot.tasks?.length && (!trigger.bot || bot.id === trigger.bot));
	const set = (bot: string | undefined, outcome: EventStart['outcome'], command = trigger.command): void =>
		onChange({ kind: 'event', ...(bot ? { bot } : {}), ...(outcome ? { outcome } : {}), ...(outcome === 'command' && command ? { command } : {}) });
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
			{!commands && tasked.length > 0 && (
				<BotRow title={t('bots.waits.task', 'Task')} hint={t('bots.event.taskHint', 'Any work, or only one of its background tasks.')}>
					<Select value="any" onValueChange={(value) => value && value !== 'any' && onChange({ kind: 'task', task: value, on: 'end' })}>
						<SelectTrigger className="w-auto max-w-64" aria-label={t('bots.waits.task', 'Task')}>
							<SelectValue>{anyWork}</SelectValue>
						</SelectTrigger>
						<SelectContent className="w-72">
							<SelectItem value="any">{anyWork}</SelectItem>
							{tasked.map((bot) => (
								<SelectGroup key={bot.id}>
									<SelectLabel>{bot.name}</SelectLabel>
									{bot.tasks?.map((task) => (
										<SelectItem key={task.id} value={task.id}>
											<span className="max-w-56 truncate">{task.text.trim().split('\n')[0]}</span>
										</SelectItem>
									))}
								</SelectGroup>
							))}
						</SelectContent>
					</Select>
				</BotRow>
			)}
			<BotRow
				title={t('bots.event.outcome', 'When it')}
				hint={commands ? t('bots.triggerCommandHint', 'The task starts each time a command ends that this bot ran in a terminal. It gets the command, its exit code and the end of its output.') : t('bots.triggerEventHint', 'The task starts each time that bot ends a piece of work: a reply in a chat with you, a task handed to it or one of its own background tasks. It gets the last reply. A bot is never started by work it led to itself.')}
			>
				<Select value={trigger.outcome ?? 'any'} onValueChange={(value) => value && set(trigger.bot, value === 'any' ? undefined : (value as EventStart['outcome']))}>
					<SelectTrigger className="w-auto" aria-label={t('bots.event.outcome', 'When it')}>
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
