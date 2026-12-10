import type { TFunction } from 'i18next';
import { PERSONA_REF_KINDS, type PersonaManifest, type PersonaRefs } from '@shared/personas';

const items = (refs: PersonaRefs | undefined, kind: (typeof PERSONA_REF_KINDS)[number]): string | undefined => {
	const list = refs?.[kind];
	if (!list) return undefined;
	return (
		list
			.map((entry) =>
				typeof entry === 'string'
					? entry
					: 'modelId' in entry
						? `${entry.providerId}/${entry.modelId}${entry.kind && entry.kind !== 'text' ? ` (${entry.kind})` : ''}`
						: [entry.id, entry.version].filter(Boolean).join(' ')
			)
			.join(', ') || '-'
	);
};

/** One row per kind the persona names: what it requires and what it only prefers. */
export function personaRefs(
	manifest: PersonaManifest,
	t: TFunction
): { readonly kind: string; readonly title: string; readonly description: string }[] {
	const theme = manifest.theme
		? [{ kind: 'theme', title: t('settings.workspaces.persona.theme'), description: manifest.theme }]
		: [];
	const rows = PERSONA_REF_KINDS.flatMap((kind) => {
		const required = items(manifest.requires, kind);
		const preferred = items(manifest.prefers, kind);
		if (!required && !preferred) return [];
		return [
			{
				kind,
				title: t(`settings.workspaces.persona.${kind}`),
				description: [
					required && t('settings.workspaces.persona.required', { items: required }),
					preferred && t('settings.workspaces.persona.preferred', { items: preferred }),
				]
					.filter(Boolean)
					.join(' '),
			},
		];
	});
	return [...rows, ...theme];
}
