import type { PersonaManifest } from '../../shared/personas';

/** The ids a persona names for `kind`, required then preferred, or `undefined` when it names none and leaves the list as is. */
export function wanted(manifest: PersonaManifest, kind: 'modes' | 'mcp'): string[] | undefined {
	const required = manifest.requires?.[kind];
	const preferred = manifest.prefers?.[kind];
	return required || preferred ? [...(required ?? []), ...(preferred ?? [])] : undefined;
}
