import path from 'node:path';
import { userDataLocation } from '../shared/user_data_location';

const ID = /^[0-9a-f-]{36}$/;

export function proposalDir(taskId?: string, proposalId?: string): string {
	const root = path.join(userDataLocation(), 'proposals');
	if (taskId === undefined) return root;
	if (!ID.test(taskId) || (proposalId !== undefined && !ID.test(proposalId))) {
		throw new Error('Invalid task proposal.');
	}
	return proposalId === undefined ? path.join(root, taskId) : path.join(root, taskId, proposalId);
}
