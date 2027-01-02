import { phrase } from '../phrase';

let active = false;

export async function withStorageLock<T>(operation: () => Promise<T>): Promise<T> {
	if (active) throw new Error(phrase('cloudRunning'));
	active = true;
	try {
		return await operation();
	} finally {
		active = false;
	}
}
