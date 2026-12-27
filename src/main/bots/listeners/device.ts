import { net, powerMonitor } from 'electron';
import type { Bot, BotTask, BotTrigger } from '../../../shared/bot';
import { triggerDelay } from '../../tasks/tasks_trigger_delay';
import { listBots } from '../list';

const SIGNALS = { wake: 'resume', unlock: 'unlock-screen', battery: 'on-battery' } as const;
const TOLD = {
	wake: 'The computer woke from sleep.',
	unlock: 'The screen was unlocked.',
	battery: 'The computer switched to battery power.',
	online: 'The network came back.',
};
// A computer reports waking before its network is back, so a run waits for the network this long before it starts without it.
const NETWORK_WAIT_MS = 60_000;
const NETWORK_CHECK_MS = 2_000;
// How often the network is looked at for a task that starts when it comes back.
const ONLINE_CHECK_MS = 30_000;

// Something the computer reports: waking, unlocking, switching to battery, or the network coming back.
// ponytail: a signal within 5 minutes of the task's last run is dropped, not queued, so a lid opened twice starts one run.
export function deviceListener(bot: Pick<Bot, 'id'>, trigger: BotTrigger, fire: (detail?: string) => void, _first: boolean, task: Pick<BotTask, 'id'>): (() => void) | undefined {
	if (trigger.kind !== 'device') return undefined;
	const { on } = trigger;
	const start = (): void => {
		const last = listBots()
			.find((item) => item.id === bot.id)
			?.runs?.find((run) => run.task === task.id)?.at;
		if (triggerDelay(0, last, Date.now()) === 0) fire(TOLD[on]);
	};
	let timer: NodeJS.Timeout | undefined;
	if (on === 'online') {
		let online = net.isOnline();
		// The network drops while the computer sleeps and is often back before the first look after it wakes.
		const asleep = (): void => {
			online = false;
		};
		timer = setInterval(() => {
			const now = net.isOnline();
			if (now && !online) start();
			online = now;
		}, ONLINE_CHECK_MS);
		timer.unref();
		powerMonitor.on('suspend', asleep);
		return () => {
			clearInterval(timer);
			powerMonitor.off('suspend', asleep);
		};
	}
	const heard = (): void => {
		clearInterval(timer);
		const until = Date.now() + NETWORK_WAIT_MS;
		timer = setInterval(() => {
			if (!net.isOnline() && Date.now() < until) return;
			clearInterval(timer);
			start();
		}, NETWORK_CHECK_MS);
		timer.unref();
	};
	const monitor: NodeJS.EventEmitter = powerMonitor;
	monitor.on(SIGNALS[on], heard);
	return () => {
		clearInterval(timer);
		monitor.off(SIGNALS[on], heard);
	};
}
