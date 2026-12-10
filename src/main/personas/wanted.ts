import type { PersonaManifest, PersonaRefs } from '../../shared/personas';

/** What a persona names for `kind`, required then preferred, or `undefined` when it names none and leaves the list as is. */
export function wanted<K extends keyof PersonaRefs>(
	manifest: PersonaManifest,
	kind: K
): NonNullable<PersonaRefs[K]>[number][] | undefined {
	const required = manifest.requires?.[kind];
	const preferred = manifest.prefers?.[kind];
	return required || preferred ? [...(required ?? []), ...(preferred ?? [])] : undefined;
}
