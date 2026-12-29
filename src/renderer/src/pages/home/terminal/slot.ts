// The elements a workspace's terminal drawer puts its parts in, kept for the window's life: its list of terminals, which the
// home sidebar takes in, and its actions, which the navigation bar takes in while the drawer fills the page; while out, each is
// kept up unseen.
const slots = new Map<string, HTMLDivElement>();

export function slot(workspace: string, part: 'list' | 'bar'): HTMLDivElement {
	const key = `${part}:${workspace}`;
	let element = slots.get(key);
	if (!element) {
		element = document.createElement('div');
		element.className = 'contents';
		slots.set(key, element);
	}
	return element;
}
