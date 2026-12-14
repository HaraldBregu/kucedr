import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { BotTrigger } from '@shared/bot';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { describeSchedule } from '../../../settings/pages/tasks/schedule';
import { BotRow } from '../Row';

type Repeat = 'hour' | 'day' | 'weekdays' | 'week' | 'custom' | 'start';

// Reads a saved cron back into the simple choices; anything else is a custom cron.
const readSchedule = (cron: string): { repeat: Repeat; time: string; weekday: string } => {
	const base = { repeat: 'custom' as Repeat, time: '09:00', weekday: '1' };
	if (cron === '0 * * * *') return { ...base, repeat: 'hour' };
	const match = /^(\d{1,2}) (\d{1,2}) \* \* (\*|1-5|[0-6])$/.exec(cron);
	if (!match) return base;
	const time = `${match[2].padStart(2, '0')}:${match[1].padStart(2, '0')}`;
	if (match[3] === '*') return { ...base, repeat: 'day', time };
	if (match[3] === '1-5') return { ...base, repeat: 'weekdays', time };
	return { repeat: 'week', time, weekday: match[3] };
};

// A background task that starts at a time: how often, on which day and at what time, or once when the app starts.
export function TimeTrigger({
	trigger,
	onChange,
}: {
	readonly trigger: Extract<BotTrigger, { kind: 'schedule' | 'start' }>;
	readonly onChange: (trigger: BotTrigger) => void;
}): ReactElement {
	const { t, i18n } = useTranslation();
	const { repeat, time, weekday } = trigger.kind === 'start' ? { repeat: 'start' as Repeat, time: '09:00', weekday: '1' } : readSchedule(trigger.cron);
	const set = (next: Repeat, at = time, day = weekday): void => {
		const [hour, minute] = (at || '09:00').split(':').map(Number);
		onChange(
			next === 'start'
				? { kind: 'start' }
				: {
						kind: 'schedule',
						cron: next === 'custom' ? '' : next === 'hour' ? '0 * * * *' : `${minute} ${hour} * * ${next === 'day' ? '*' : next === 'weekdays' ? '1-5' : day}`,
					}
		);
	};
	const labels: Record<Repeat, string> = {
		hour: t('bots.every.hour', 'Every hour'),
		day: t('bots.every.day', 'Every day'),
		weekdays: t('bots.every.weekdays', 'Monday to Friday'),
		week: t('bots.every.week', 'Every week'),
		custom: t('bots.every.custom', 'Custom schedule'),
		start: t('bots.watch.start', 'When the app starts'),
	};
	// 7 January 2024 is a Sunday, cron's day 0.
	const dayName = (day: string): string => new Intl.DateTimeFormat(i18n.language, { weekday: 'long' }).format(new Date(2024, 0, 7 + Number(day)));
	return (
		<>
			<BotRow title={t('bots.repeats', 'Repeats')} hint={t('bots.scheduleHint', 'It runs only while the app is open.')}>
				<Select value={repeat} onValueChange={(value) => value && set(value as Repeat)}>
					<SelectTrigger className="w-auto" aria-label={t('bots.repeats', 'Repeats')}>
						<SelectValue>{labels[repeat]}</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{(Object.keys(labels) as Repeat[]).map((value) => (
							<SelectItem key={value} value={value}>
								{labels[value]}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</BotRow>
			{repeat === 'week' && (
				<BotRow title={t('bots.weekday', 'Day')}>
					<Select value={weekday} onValueChange={(value) => value && set(repeat, time, value)}>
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
				</BotRow>
			)}
			{(repeat === 'day' || repeat === 'weekdays' || repeat === 'week') && (
				<BotRow title={t('bots.time', 'Time')}>
					<Input type="time" value={time} onChange={(event) => set(repeat, event.target.value)} aria-label={t('bots.time', 'Time')} className="w-28 focus-visible:outline-none!" />
				</BotRow>
			)}
			{trigger.kind === 'schedule' && repeat === 'custom' && (
				<BotRow
					title={t('bots.cron', 'Cron expression')}
					hint={trigger.cron.trim() ? describeSchedule(trigger.cron.trim(), t) : t('bots.cronHint', 'A cron expression: minute, hour, day of month, month, day of week.')}
					below
				>
					<Input
						value={trigger.cron}
						onChange={(event) => onChange({ kind: 'schedule', cron: event.target.value })}
						placeholder="0 9 * * 1-5"
						aria-label={t('bots.cron', 'Cron expression')}
						className="font-mono focus-visible:outline-none!"
					/>
				</BotRow>
			)}
		</>
	);
}
