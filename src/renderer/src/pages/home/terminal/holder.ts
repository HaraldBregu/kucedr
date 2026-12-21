// The element a workspace's terminal drawer runs in, kept for the window's life: the home page takes it in while it shows
// that workspace's drawer, and while it is out the drawer's terminals run on unseen.
const holders = new Map<string, HTMLDivElement>();

export function holder(workspace: string): HTMLDivElement {
	let element = holders.get(workspace);
	if (!element) {
		element = document.createElement('div');
		element.className = 'flex min-h-0 min-w-0 flex-1';
		holders.set(workspace, element);
	}
	return element;
}
