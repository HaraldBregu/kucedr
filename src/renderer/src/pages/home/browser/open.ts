export async function openBrowser(chat: string, url?: string): Promise<void> {
	const { tabs, detached } = await window.browserPane.state();
	if (url === undefined && tabs.length) return detached ? window.browserPane.detach() : undefined;
	if (!url && document.activeElement instanceof HTMLElement) document.activeElement.blur();
	await window.browserPane.command({ command: 'new', chat, url });
}
