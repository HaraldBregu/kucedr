import { powerMonitor } from 'electron';
import cron, { type ScheduledTask } from 'node-cron';

type Reporting = ScheduledTask & { emit(event: 'execution:missed'): void };

export function resumeSchedules(): void {
	if (process.platform !== 'linux') return;
	const due = new Map<ScheduledTask, Date | null>();
	powerMonitor.on('suspend', () => {
		due.clear();
		for (const task of cron.getTasks().values()) due.set(task, task.getNextRun());
	});
	powerMonitor.on('resume', () => {
		for (const task of cron.getTasks().values()) {
			const at = due.get(task);
			void task.stop();
			void task.start();
			if (at && at.getTime() <= Date.now()) (task as Reporting).emit('execution:missed');
		}
		due.clear();
	});
}
