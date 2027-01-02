import path from 'node:path';
import { userDataLocation } from '../shared/user_data_location';

export function pageDir(): string {
	return path.join(userDataLocation(), 'task-pages');
}
