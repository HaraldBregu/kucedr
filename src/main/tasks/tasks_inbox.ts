import { loadMessagesBySessionId } from '../agent/session/session_load_messages_by_session_id';
import { toTextContent } from '../agent/session/session_to_text_content';
import { currentWorkspace } from '../workspaces/current';
import { links } from './tasks_links';
import { listSchedules } from './tasks_list_schedules';
import type { TaskReport } from './tasks_types';

const MAX_REPORTS = 50;
const MAX_REPORT_CHARS = 2000;

export function inbox(): TaskReport[] {
	const { sessions } = currentWorkspace();
	return listSchedules()
		.flatMap((schedule) =>
			(schedule.runs ?? []).map((run) => ({ ...run, taskId: schedule.id, name: schedule.name }))
		)
		.sort((left, right) => right.at.localeCompare(left.at))
		.slice(0, MAX_REPORTS)
		.map((run) => {
			const reply = run.sessionId
				? loadMessagesBySessionId(run.sessionId, sessions, false).findLast(
						(message) => message.role === 'assistant'
					)
				: undefined;
			const text = reply ? toTextContent(reply.content) : '';
			return { ...run, report: text.slice(0, MAX_REPORT_CHARS), links: links(text) };
		});
}
