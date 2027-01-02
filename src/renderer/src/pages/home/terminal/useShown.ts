import { useSyncExternalStore } from 'react';
import { shown, watchers, type Live } from './live';

let version = 0;
watchers.add(() => version++);
const watch = (listener: () => void): (() => void) => {
	watchers.add(listener);
	return () => watchers.delete(listener);
};

// The terminal of a chat or shell in this window, and again whenever its name, marks, search or commands change.
export function useShown(session: string): Live | undefined {
	useSyncExternalStore(watch, () => version);
	return shown.get(session);
}
