import { app, BrowserWindow, desktopCapturer } from 'electron';
import { DEFAULT_WORKSPACE } from '../../../../shared/workspaces_types';
import { boundWorkspaces } from '../../../workspaces/bound';
import { currentWorkspace } from '../../../workspaces/current';

export async function captureSource(
	target: 'full_screen' | 'workspace' | 'application' | undefined,
	sourceId: string | undefined
) {
	const shown = BrowserWindow.getAllWindows().find(
		(window) =>
			(boundWorkspaces.get(window.webContents.id) ?? DEFAULT_WORKSPACE) === currentWorkspace().id
	);
	if (!sourceId && (target === 'workspace' || target === 'application') && !shown)
		throw new Error('No window shows this workspace, so the app window cannot be recorded.');
	const portal =
		process.platform === 'linux' &&
		Boolean(process.env.WAYLAND_DISPLAY) &&
		process.env.XDG_SESSION_TYPE?.startsWith('wayland');
	const types: ('screen' | 'window')[] =
		portal && target === 'full_screen' ? ['screen'] : ['screen', 'window'];
	const sources = await desktopCapturer.getSources({ types }).catch((cause: unknown) => {
		if (process.platform !== 'darwin') throw cause;
		throw new Error(
			'macOS has not allowed Screen Recording for Kucedr yet. The user can allow it in Settings > Permissions, then reopen Kucedr.',
			{ cause }
		);
	});
	if (sources.length === 0) {
		throw new Error('No display or window is available to record.');
	}
	if (portal) return sources[0].id;
	const windows = sources.filter((source) => !source.id.startsWith('screen:'));
	const applicationSource =
		windows.find((source) => source.id === shown?.getMediaSourceId()) ??
		windows.find((source) => source.name.toLocaleLowerCase().includes(app.getName().toLocaleLowerCase()));
	const selectedSource = sourceId
		? sources.find((source) => source.id === sourceId)
		: target === 'full_screen'
			? sources.find((source) => source.id.startsWith('screen:'))
			: target
				? applicationSource
				: undefined;
	if (!selectedSource && !target && !sourceId) {
		return {
			status: 'selection_required' as const,
			sources: sources.map((source) => ({
				id: source.id,
				name: source.name || 'Untitled source',
				type: source.id.startsWith('screen:') ? ('screen' as const) : ('window' as const),
			})),
		};
	}
	if (!selectedSource) {
		if (target) {
			throw new Error(`No ${target.replace('_', ' ')} source is available to record.`);
		}
		throw new Error('The selected screen source is no longer available. Start again to choose a source.');
	}
	return selectedSource.id;
}
