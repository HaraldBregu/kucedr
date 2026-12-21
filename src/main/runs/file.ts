import path from 'node:path';
import { userDataLocation } from '../shared/user_data_location';

export function runFile(name: string): string {
	return path.join(userDataLocation(), 'logs', 'runs', name);
}
