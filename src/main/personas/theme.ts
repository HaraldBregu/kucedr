import type { ThemeSelection } from '../../shared/plugin_types';
import { readPersona } from './read';
import { getActivePersona } from './state';

/** The theme the persona on in `workspaceId` asks for, as `<plugin id>/<theme id>`. */
export function personaTheme(workspaceId: string): ThemeSelection | undefined {
	const active = getActivePersona(workspaceId);
	if (!active) return undefined;
	try {
		const persona = readPersona(active.name);
		const [pluginId, themeId] = persona.hash === active.hash ? (persona.manifest.theme?.split('/') ?? []) : [];
		return pluginId && themeId ? { pluginId, themeId } : undefined;
	} catch {
		return undefined;
	}
}
