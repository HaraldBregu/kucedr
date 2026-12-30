import { scoped } from '@/spaces/scoped';

// Lets the chat page show the browser when it opens next, though it was hidden there before; an open one hears showBrowser.
export function revealBrowser(): void {
	sessionStorage.removeItem(scoped('home-browser-hidden'));
}
