// The element a workspace's terminal drawer lists its terminals in, kept for the window's life: the home sidebar takes in the
// current workspace's, and while it is out the list is kept up unseen.
const lists = new Map<string, HTMLDivElement>();

export function list(workspace: string): HTMLDivElement {
	let element = lists.get(workspace);
	if (!element) {
		element = document.createElement('div');
		lists.set(workspace, element);
	}
	return element;
}
