import i18next from 'i18next';

// Asks in the system's own dialog whether terminals with something in them can be killed; running: what still runs there.
export function sure(running: readonly string[]): Promise<boolean> {
	return window.win.confirmDelete(
		i18next.t('terminal.killTitle', 'Kill the terminal?'),
		running.length
			? i18next.t('terminal.killDescription', { command: running.join(', '), defaultValue: 'Still running: {{command}}' })
			: i18next.t('terminal.killContent', 'What it shows will be lost.')
	);
}
