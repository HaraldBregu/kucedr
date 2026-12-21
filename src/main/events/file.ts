import path from 'node:path';
import { userDataLocation } from '../shared/user_data_location';

export function eventsFile(): string {
	return path.join(userDataLocation(), 'logs', 'events', 'events.jsonl');
}
