import type { TFunction } from 'i18next';
import type { PersonaMissing } from '@shared/personas';

export function describeMissing({ kind, id, version, found }: PersonaMissing, t: TFunction): string {
	if (kind === 'model') return t('settings.workspaces.persona.missingModel', { id });
	if (kind === 'mcp') return t('settings.workspaces.persona.missingMcp', { id });
	if (kind === 'mode') return t('settings.workspaces.persona.missingMode', { id });
	if (kind === 'app') return t('settings.workspaces.persona.missingApp', { id });
	if (kind === 'script') return t('settings.workspaces.persona.missingScript', { id });
	if (kind === 'tool') return t('settings.workspaces.persona.missingTool', { id });
	if (found === undefined)
		return t('settings.workspaces.persona.missingSkill', { id: [id, version].filter(Boolean).join(' ') });
	return t(found ? 'settings.workspaces.persona.missingRange' : 'settings.workspaces.persona.missingVersion', {
		id,
		version,
		found,
	});
}
