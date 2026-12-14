import { useState, type ReactElement } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Bot, BotTaskInput, BotTrigger } from '@shared/bot';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { describeSchedule } from '../../settings/pages/tasks/schedule';
import { BotRow } from './Row';

type When = 'manual' | 'hour' | 'day' | 'weekdays' | 'week' | 'custom' | 'files' | 'start' | 'webhook' | 'event' | 'wake' | 'unlock' | 'online' | 'battery';

// The choices that are a trigger as they stand; the others are schedules.
const TRIGGERS: Partial<Record<When, BotTrigger>> = {
	files: { kind: 'files', folder: '' },
	start: { kind: 'start' },
	webhook: { kind: 'webhook' },
	event: { kind: 'event' },
	wake: { kind: 'device', on: 'wake' },
	unlock: { kind: 'device', on: 'unlock' },
	online: { kind: 'device', on: 'online' },
	battery: { kind: 'device', on: 'battery' },
};

// Reads a saved cron back into the simple choices; anything else is a custom cron.
const readSchedule = (cron: string): { when: When; time: string; weekday: string } => {
	const base = { when: 'custom' as When, time: '09:00', weekday: '1' };
	if (cron === '0 * * * *') return { ...base, when: 'hour' };
	const match = /^(\d{1,2}) (\d{1,2}) \* \* (\*|1-5|[0-6])$/.exec(cron);
	if (!match) return base;
	const time = `${match[2].padStart(2, '0')}:${match[1].padStart(2, '0')}`;
	if (match[3] === '*') return { ...base, when: 'day', time };
	if (match[3] === '1-5') return { ...base, when: 'weekdays', time };
	return { when: 'week', time, weekday: match[3] };
};

// One background task in the bot form: what the bot does by itself and what starts it.
// botId: the saved bot the task belongs to; bots: the other bots of the workspace, which the task can wait for.
export function BotTaskRow({
	task,
	botId,
	bots = [],
	onChange,
	onRemove,
}: {
	readonly task: BotTaskInput;
	readonly botId?: string;
	readonly bots?: readonly Bot[];
	readonly onChange: (task: BotTaskInput) => void;
	readonly onRemove?: () => void;
}): ReactElement {
	const { t, i18n } = useTranslation();
	const [copied, setCopied] = useState(false);
	const { trigger, ...rest } = task;
	const { when, time, weekday } =
		trigger?.kind === 'schedule'
			? readSchedule(trigger.cron)
			: { when: (trigger?.kind === 'device' ? trigger.on : (trigger?.kind ?? 'manual')) as When, time: '09:00', weekday: '1' };
	const start = (next: When, at = time, day = weekday): void => {
		const [hour, minute] = (at || '09:00').split(':').map(Number);
		const fixed = TRIGGERS[next];
		onChange({
			...rest,
			...(next === 'manual'
				? {}
				: fixed
					? { trigger: fixed }
					: {
							trigger: {
								kind: 'schedule',
								cron:
									next === 'custom'
										? ''
										: next === 'hour'
											? '0 * * * *'
											: `${minute} ${hour} * * ${next === 'day' ? '*' : next === 'weekdays' ? '1-5' : day}`,
							},
						}),
		});
	};
	// The task has an address once it was saved with this trigger.
	const address = botId && task.id && task.hook ? { bot: botId, task: task.id } : undefined;
	const copy = (): void => {
		if (!address) return;
		void window.bots
			.hook(address.bot, address.task)
			.then(({ port, token }) =>
				navigator.clipboard.writeText(
					`curl -X POST http://127.0.0.1:${port}/hook/${address.task} -H "Authorization: Bearer ${token}" -H "Content-Type: text/plain" -d "What happened"`
				)
			)
			.then(() => {
				setCopied(true);
				setTimeout(() => setCopied(false), 2000);
			})
			.catch(() => undefined);
	};
	const outcomes = {
		any: t('bots.event.any', 'Finishes or fails'),
		done: t('bots.event.done', 'Finishes'),
		failed: t('bots.event.failed', 'Fails'),
	};
	const anyBot = t('bots.event.anyBot', 'Any bot');
	const labels: Record<When, string> = {
		manual: t('bots.every.none', 'Only when I start it'),
		hour: t('bots.every.hour', 'Every hour'),
		day: t('bots.every.day', 'Every day'),
		weekdays: t('bots.every.weekdays', 'Monday to Friday'),
		week: t('bots.every.week', 'Every week'),
		custom: t('bots.every.custom', 'Custom schedule'),
		files: t('bots.watch.files', 'When files change in a folder'),
		start: t('bots.watch.start', 'When the app starts'),
		webhook: t('bots.watch.webhook', 'When a web request arrives'),
		event: t('bots.watch.event', 'When another bot ends a task'),
		wake: t('bots.watch.wake', 'When the computer wakes'),
		unlock: t('bots.watch.unlock', 'When the screen is unlocked'),
		online: t('bots.watch.online', 'When the network comes back'),
		battery: t('bots.watch.battery', 'When the computer switches to battery'),
	};
	// 7 January 2024 is a Sunday, cron's day 0.
	const dayName = (day: string): string =>
		new Intl.DateTimeFormat(i18n.language, { weekday: 'long' }).format(new Date(2024, 0, 7 + Number(day)));
	const hint =
		trigger?.kind === 'files'
			? t('bots.triggerFilesHint', 'A folder inside the workspace files; leave it empty for all of them. The task starts once the folder has been quiet for 30 seconds, at most every 5 minutes.')
			: trigger?.kind === 'schedule' && when === 'custom'
				? trigger.cron.trim()
					? describeSchedule(trigger.cron.trim(), t)
					: t('bots.cronHint', 'A cron expression: minute, hour, day of month, month, day of week.')
				: trigger?.kind === 'webhook'
					? address
						? t('bots.triggerWebhookHint', 'A request to an address on this computer starts the task, and the bot gets what it sends. It works while the app is open, at most every 5 minutes, and the address changes when the app restarts.')
						: t('bots.triggerWebhookSave', 'A request to an address on this computer starts the task, and the bot gets what it sends. Save the bot to get the address.')
					: trigger?.kind === 'event'
						? t('bots.triggerEventHint', 'The task starts when that bot ends one of its own background tasks, and gets its last reply. A bot is never started by a run it led to itself.')
						: trigger?.kind === 'device'
							? t('bots.triggerDeviceHint', 'It runs only while the app is open, at most every 5 minutes. Unlocking and battery are not reported on Linux.')
							: trigger
								? t('bots.scheduleHint', 'It runs only while the app is open.')
								: undefined;
	return (
		<BotRow title={t('bots.task', 'Task')} hint={hint} below>
			<Textarea
				value={task.text}
				maxLength={4000}
				onChange={(event) => onChange({ ...task, text: event.target.value })}
				placeholder={t('bots.taskPlaceholder', 'Check the inbox folder, file what is new and write a summary…')}
				aria-label={t('bots.task', 'Task')}
				className="max-h-40 min-h-16 focus-visible:outline-none! focus-visible:border-input focus-visible:ring-0"
			/>
			<div className="flex w-full flex-wrap items-center gap-2">
				<Select value={when} onValueChange={(value) => value && start(value as When)}>
					<SelectTrigger className="w-auto" aria-label={t('bots.starts', 'Starts')}>
						<SelectValue>{labels[when]}</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{(Object.keys(labels) as When[]).map((value) => (
							<SelectItem key={value} value={value}>
								{labels[value]}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				{when === 'week' && (
					<Select value={weekday} onValueChange={(value) => value && start(when, time, value)}>
						<SelectTrigger className="w-auto capitalize" aria-label={t('bots.weekday', 'Day')}>
							<SelectValue>{dayName(weekday)}</SelectValue>
						</SelectTrigger>
						<SelectContent>
							{['1', '2', '3', '4', '5', '6', '0'].map((day) => (
								<SelectItem key={day} value={day} className="capitalize">
									{dayName(day)}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				)}
				{(when === 'day' || when === 'weekdays' || when === 'week') && (
					<Input type="time" value={time} onChange={(event) => start(when, event.target.value)} aria-label={t('bots.time', 'Time')} className="w-28 focus-visible:outline-none!" />
				)}
				{trigger?.kind === 'schedule' && when === 'custom' && (
					<Input
						value={trigger.cron}
						onChange={(event) => onChange({ ...rest, trigger: { kind: 'schedule', cron: event.target.value } })}
						placeholder="0 9 * * 1-5"
						aria-label={t('bots.cron', 'Cron expression')}
						className="min-w-0 flex-1 font-mono focus-visible:outline-none!"
					/>
				)}
				{trigger?.kind === 'files' && (
					<Input
						value={trigger.folder}
						maxLength={500}
						onChange={(event) => onChange({ ...rest, trigger: { kind: 'files', folder: event.target.value } })}
						placeholder="inbox"
						aria-label={t('bots.triggerFolder', 'Folder')}
						className="min-w-0 flex-1 focus-visible:outline-none!"
					/>
				)}
				{trigger?.kind === 'event' && (
					<>
						<Select value={trigger.bot ?? 'any'} onValueChange={(value) => value && onChange({ ...rest, trigger: { kind: 'event', ...(value === 'any' ? {} : { bot: value }), ...(trigger.outcome ? { outcome: trigger.outcome } : {}) } })}>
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
						<Select
							value={trigger.outcome ?? 'any'}
							onValueChange={(value) => value && onChange({ ...rest, trigger: { kind: 'event', ...(trigger.bot ? { bot: trigger.bot } : {}), ...(value === 'any' ? {} : { outcome: value as 'done' | 'failed' }) } })}
						>
							<SelectTrigger className="w-auto" aria-label={t('bots.event.outcome', 'Outcome')}>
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
					</>
				)}
				{trigger?.kind === 'webhook' && address && (
					<Button type="button" variant="outline" size="sm" onClick={copy}>
						{copied ? <Check /> : <Copy />}
						{copied ? t('bots.webhookCopied', 'Copied') : t('bots.webhookCopy', 'Copy command')}
					</Button>
				)}
				{onRemove && (
					<Button type="button" variant="ghost" size="icon-sm" onClick={onRemove} aria-label={t('bots.removeTask', 'Remove task')} title={t('bots.removeTask', 'Remove task')} className="ml-auto">
						<X />
					</Button>
				)}
			</div>
		</BotRow>
	);
}
